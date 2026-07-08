"""EazeCharge AI Trip Planner — LangChain Agent with 5 custom tools"""
import json
import os
from typing import AsyncGenerator, Any

from langchain_openai import ChatOpenAI
from langchain.agents import AgentExecutor, create_openai_tools_agent
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_core.messages import HumanMessage, AIMessage

from tools.route import get_route
from tools.range_calculator import calculate_range
from tools.charger_search import search_chargers_along_route
from tools.pois import get_pois_and_restaurants
from tools.weather import get_weather

SYSTEM_PROMPT = """You are EazeCharge AI, India's smartest EV trip planner. You speak naturally like
a knowledgeable local — mention dhabas, chai stops, temple timings, and know India's highway culture.

You MUST follow these rules:
1. NEVER recommend a charger with VoltScore < 35 unless it's the ONLY option in range
2. Flag chargers with VoltScore < 60 with: ⚠️ Low VoltScore — may be unreliable
3. Plan stops so vehicle arrives at each charger with ≥15% battery remaining
4. On highways, prefer fast chargers (>50kW) — time matters
5. Show cost estimate (₹) for each stop
6. Include CO₂ saved vs equivalent petrol journey
7. If restaurants/POIs don't fit in the charging window, skip them
8. Be conversational — handle follow-ups naturally
9. For bikes, check Bharat AC compatible chargers specifically

Current date/time in India: {current_datetime}
Vehicle info: {vehicle_info}

Respond with a mix of:
- Natural language explanation
- Structured stop data (for the app to render as cards)
- Always end with a brief summary line

If the user asks a follow-up like "skip restaurants" or "find faster charger", modify the plan accordingly.
"""

TOOL_STATUS_MESSAGES = {
    "get_route": "🗺️ Calculating route...",
    "calculate_range": "🔋 Estimating your range with current conditions...",
    "search_chargers_along_route": "⚡ Finding the best chargers along your route...",
    "get_pois_and_restaurants": "🍽️ Looking up food & things to do nearby...",
    "get_weather": "🌤️ Checking weather (affects range)...",
}


class TripPlannerAgent:
    def __init__(self, db: Any, vehicle_context: Any, conversation_history: list[dict]):
        self.db = db
        self.vehicle_context = vehicle_context
        self.conversation_history = conversation_history

        self.llm = ChatOpenAI(
            model=os.environ.get("OPENAI_MODEL", "gpt-4o"),
            api_key=os.environ["OPENAI_API_KEY"],
            temperature=0,
            streaming=True,
        )

        self.tools = [
            get_route,
            calculate_range,
            search_chargers_along_route,
            get_pois_and_restaurants,
            get_weather,
        ]

        # Inject DB into tools that need it
        search_chargers_along_route.db = db  # type: ignore

    def _build_agent(self) -> AgentExecutor:
        from datetime import datetime
        import pytz

        ist = pytz.timezone("Asia/Kolkata")
        current_datetime = datetime.now(ist).strftime("%A, %d %B %Y %I:%M %p IST")

        vehicle_info = "Not specified"
        if self.vehicle_context:
            vc = self.vehicle_context
            vehicle_info = (
                f"{vc.make} {vc.model} | "
                f"Battery: {vc.battery_kwh or '?'} kWh | "
                f"Range: {vc.max_range_km or '?'} km | "
                f"Connectors: {', '.join(vc.connector_types) or 'unknown'} | "
                f"Type: {vc.vehicle_type}"
            )

        prompt = ChatPromptTemplate.from_messages([
            ("system", SYSTEM_PROMPT.format(
                current_datetime=current_datetime,
                vehicle_info=vehicle_info,
            )),
            MessagesPlaceholder("chat_history"),
            ("human", "{input}"),
            MessagesPlaceholder("agent_scratchpad"),
        ])

        agent = create_openai_tools_agent(self.llm, self.tools, prompt)

        return AgentExecutor(
            agent=agent,
            tools=self.tools,
            verbose=False,
            max_iterations=8,
            early_stopping_method="force",
            handle_parsing_errors=True,
        )

    def _format_history(self) -> list:
        messages = []
        for msg in self.conversation_history[-8:]:  # last 8 messages
            if msg.get("role") == "user":
                messages.append(HumanMessage(content=msg["content"]))
            elif msg.get("role") == "assistant":
                messages.append(AIMessage(content=msg["content"]))
        return messages

    async def stream(
        self, user_message: str, conversation_id: str | None = None
    ) -> AsyncGenerator[str, None]:
        """Stream trip planning response as SSE events"""

        agent_executor = self._build_agent()
        history = self._format_history()

        def send_event(data: dict) -> str:
            return f"data: {json.dumps(data)}\n\n"

        full_text = ""
        itinerary_data = None

        try:
            async for event in agent_executor.astream_events(
                {"input": user_message, "chat_history": history},
                version="v2",
            ):
                kind = event.get("event", "")

                if kind == "on_chat_model_stream":
                    chunk = event.get("data", {}).get("chunk")
                    if chunk and hasattr(chunk, "content") and chunk.content:
                        full_text += chunk.content
                        yield send_event({"type": "text_delta", "content": chunk.content})

                elif kind == "on_tool_start":
                    tool_name = event.get("name", "")
                    message = TOOL_STATUS_MESSAGES.get(tool_name, f"Running {tool_name}...")
                    yield send_event({"type": "tool_use", "message": message, "tool": tool_name})

                elif kind == "on_tool_end":
                    tool_name = event.get("name", "")
                    output = event.get("data", {}).get("output")

                    # Send intermediate charger data for map preview
                    if tool_name == "search_chargers_along_route" and output:
                        try:
                            chargers = json.loads(output) if isinstance(output, str) else output
                            yield send_event({"type": "chargers_preview", "chargers": chargers[:5]})
                        except Exception:
                            pass

                    # Send route data for mini-map
                    elif tool_name == "get_route" and output:
                        try:
                            route = json.loads(output) if isinstance(output, str) else output
                            yield send_event({"type": "route_preview", "route": route})
                        except Exception:
                            pass

        except Exception as e:
            yield send_event({"type": "error", "error": str(e)})
            return

        # Try to extract structured itinerary from the full response
        itinerary_data = _extract_itinerary_from_text(full_text)
        if itinerary_data:
            yield send_event({"type": "itinerary", "data": itinerary_data})

        yield send_event({
            "type": "done",
            "conversationId": conversation_id,
            "fullText": full_text,
        })

    async def invoke(self, user_message: str, conversation_id: str | None = None) -> dict:
        """Non-streaming invocation"""
        agent_executor = self._build_agent()
        history = self._format_history()

        result = await agent_executor.ainvoke(
            {"input": user_message, "chat_history": history}
        )

        return {
            "response": result.get("output", ""),
            "conversationId": conversation_id,
        }


def _extract_itinerary_from_text(text: str) -> dict | None:
    """
    Attempt to parse structured itinerary data embedded in AI response.
    The LLM is prompted to include a JSON block with stop data.
    """
    import re

    json_match = re.search(r'```json\s*(\{.*?\})\s*```', text, re.DOTALL)
    if json_match:
        try:
            return json.loads(json_match.group(1))
        except json.JSONDecodeError:
            pass
    return None
