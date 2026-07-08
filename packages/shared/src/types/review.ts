export interface Review {
  id: string
  userId: string
  userName: string
  userAvatarUrl?: string
  chargerId: string
  sessionId: string | null
  rating: number
  body: string | null
  tips: string | null
  photos: string[]
  videoUrl: string | null
  isApproved: boolean
  likes: number
  createdAt: string
}

export interface ReviewSummary {
  averageRating: number
  totalReviews: number
  breakdown: Record<1 | 2 | 3 | 4 | 5, number>
}

export interface CreateReviewRequest {
  rating: number
  body?: string
  tips?: string
  sessionId?: string
  photos?: File[]
  video?: File
}
