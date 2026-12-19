import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { setAuthToken, type ReviewInput } from '../api'
import { callsTo, mockFetch } from '../test/utils'
import { ReviewForm } from './ReviewForm'

function file(name: string, type: string, size = 1000) {
  const f = new File(['x'], name, { type })
  Object.defineProperty(f, 'size', { value: size })
  return f
}

function setup() {
  let n = 0
  const uploaded: File[] = []
  const fetchMock = mockFetch({
    'POST /api/uploads': ({ body }) => {
      uploaded.push((body as FormData).get('file') as File)
      n += 1
      return { status: 201, body: { url: `/uploads/2026/12/img${n}.jpg` } }
    },
  })
  const onSubmit = vi.fn(async (input: ReviewInput) => {
    void input
    return null as string | null
  })
  setAuthToken('t')
  // applyAccept: false so we can pick a file the <input accept> would normally hide.
  const user = userEvent.setup({ applyAccept: false })
  render(<ReviewForm submitLabel="Post review" onSubmit={onSubmit} />)
  return { user, fetchMock, onSubmit, uploaded }
}

describe('ReviewForm', () => {
  it('rejects files that are not JPEG/PNG/WebP or are over 5 MB, without uploading', async () => {
    const { user, fetchMock } = setup()
    const input = screen.getByLabelText('Photos (optional)')

    await user.upload(input, file('notes.pdf', 'application/pdf'))
    expect(await screen.findByRole('alert')).toHaveTextContent('“notes.pdf” isn\'t a JPEG, PNG or WebP image.')

    await user.upload(input, file('huge.jpg', 'image/jpeg', 6 * 1024 * 1024))
    expect(await screen.findByRole('alert')).toHaveTextContent('“huge.jpg” is larger than 5 MB.')

    expect(callsTo(fetchMock, 'POST', '/api/uploads')).toHaveLength(0)
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('uploads valid photos as multipart "file" and sends their URLs with the review', async () => {
    const { user, fetchMock, onSubmit, uploaded } = setup()
    const input = screen.getByLabelText('Photos (optional)')

    await user.upload(input, [file('a.jpg', 'image/jpeg'), file('b.png', 'image/png'), file('c.gif', 'image/gif')])
    expect(await screen.findByRole('img', { name: 'Selected photo 2' })).toHaveAttribute('src', '/uploads/2026/12/img2.jpg')
    expect(screen.getByRole('alert')).toHaveTextContent('“c.gif” isn\'t a JPEG, PNG or WebP image.')
    expect(uploaded.map((f) => f.name)).toEqual(['a.jpg', 'b.png'])
    const [, init] = callsTo(fetchMock, 'POST', '/api/uploads')[0]
    expect(init?.body).toBeInstanceOf(FormData)
    const headers = (init?.headers ?? {}) as Record<string, string>
    expect(headers['Content-Type']).toBeUndefined()
    expect(headers.Authorization).toBe('Bearer t')

    // Remove one, then post.
    await user.click(screen.getByRole('button', { name: 'Remove photo 1' }))
    await user.click(screen.getByRole('radio', { name: /4 stars/ }))
    await user.type(screen.getByLabelText('Comment (optional)'), 'Lovely cake')
    await user.click(screen.getByRole('button', { name: 'Post review' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit).toHaveBeenCalledWith({ rating: 4, comment: 'Lovely cake', imageUrls: ['/uploads/2026/12/img2.jpg'] })
  })

  it('allows at most 4 photos', async () => {
    const { user, fetchMock } = setup()
    const input = screen.getByLabelText('Photos (optional)')
    await user.upload(input, [1, 2, 3, 4, 5].map((i) => file(`${i}.jpg`, 'image/jpeg')))
    expect(await screen.findByRole('alert')).toHaveTextContent('Only 4 more photos fit.')
    await waitFor(() => expect(screen.getAllByRole('img')).toHaveLength(4))
    expect(callsTo(fetchMock, 'POST', '/api/uploads')).toHaveLength(4)
    expect(input).toBeDisabled()
  })

  it('needs a star rating', async () => {
    const { user, onSubmit } = setup()
    await user.click(screen.getByRole('button', { name: 'Post review' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Please choose a rating')
    expect(onSubmit).not.toHaveBeenCalled()
  })
})
