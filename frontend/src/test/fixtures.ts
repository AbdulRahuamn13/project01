import type { ProviderDetail, ProviderSummary, Review } from '../api'

export function makeProvider(overrides: Partial<ProviderSummary> = {}): ProviderSummary {
  return {
    id: 'abc-123',
    name: 'Ravi Plumbing Works',
    categoryId: 1,
    categoryName: 'Plumbing',
    categoryKind: 'service',
    type: 'skill',
    area: 'Nooranad',
    maskedPhone: '+91 98xxxxxx10',
    averageRating: 4.5,
    reviewCount: 12,
    isVerified: false,
    profileImageUrl: null,
    location: { lat: 9.18, lng: 76.63, approximate: true },
    distanceKm: null,
    ...overrides,
  }
}

export function makeDetail(overrides: Partial<ProviderDetail> = {}): ProviderDetail {
  return {
    ...makeProvider(),
    description: '',
    createdAt: '2026-12-01T10:00:00Z',
    address: null,
    images: [],
    ratingBreakdown: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
    isMine: false,
    ...overrides,
  }
}

export function makeReview(overrides: Partial<Review> = {}): Review {
  return {
    id: 'r1',
    rating: 4,
    comment: 'Good work',
    authorName: 'User 3210',
    authorImageUrl: null,
    createdAt: '2026-12-02T10:00:00Z',
    updatedAt: null,
    isMine: false,
    imageUrls: [],
    ownerReply: null,
    ...overrides,
  }
}
