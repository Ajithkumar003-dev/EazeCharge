import { Tabs } from 'expo-router'
import { StyleSheet, View, Text } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { BlurView } from 'expo-blur'
import { COLORS } from '@eazecharge/shared'

function TabBarIcon({ name, focused, color }: { name: any; focused: boolean; color: string }) {
  return (
    <Ionicons
      name={name}
      size={22}
      color={color}
      style={{ opacity: focused ? 1 : 0.6 }}
    />
  )
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: styles.tabBar,
        tabBarActiveTintColor: COLORS.electricBlue,
        tabBarInactiveTintColor: '#666',
        tabBarLabelStyle: styles.tabLabel,
        tabBarBackground: () => (
          <BlurView intensity={80} tint="dark" style={StyleSheet.absoluteFill} />
        ),
      }}
    >
      <Tabs.Screen
        name="map"
        options={{
          title: 'Map',
          tabBarIcon: ({ focused, color }) => (
            <TabBarIcon name={focused ? 'map' : 'map-outline'} focused={focused} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: 'Bookings',
          tabBarIcon: ({ focused, color }) => (
            <TabBarIcon name={focused ? 'calendar' : 'calendar-outline'} focused={focused} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="ai-planner"
        options={{
          title: 'AI Plan',
          tabBarIcon: ({ focused, color }) => (
            <View style={[styles.aiIcon, focused && styles.aiIconActive]}>
              <Ionicons name="flash" size={20} color={focused ? '#0A0A0F' : COLORS.electricBlue} />
            </View>
          ),
          tabBarLabel: () => (
            <Text style={[styles.tabLabel, { color: COLORS.electricBlue }]}>AI Plan</Text>
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ focused, color }) => (
            <TabBarIcon name={focused ? 'person' : 'person-outline'} focused={focused} color={color} />
          ),
        }}
      />
    </Tabs>
  )
}

const styles = StyleSheet.create({
  tabBar: {
    position: 'absolute',
    borderTopWidth: 0,
    borderTopColor: 'rgba(255,255,255,0.08)',
    elevation: 0,
    height: 60,
    backgroundColor: 'transparent',
  },
  tabLabel: {
    fontSize: 10,
    fontFamily: 'PlusJakartaSans_600SemiBold',
    marginBottom: 4,
  },
  aiIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(0,212,255,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(0,212,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiIconActive: {
    backgroundColor: COLORS.electricBlue,
    borderColor: COLORS.electricBlue,
  },
})
