import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppDataState, MemberProfile } from '../types/domain';
import { buildBackupPayload } from '../utils/exportBackup';

const profile = (id: 'kari' | 'emi', avatarUrl?: string, avatarPath?: string): MemberProfile => ({
  id,
  name: id === 'kari' ? 'Kari' : 'Emi',
  email: `${id}@example.test`,
  shortBio: '',
  avatarUrl,
  avatarPath,
});

const data: AppDataState = {
  events: [
    {
      id: 'event-1',
      title: 'Dinner',
      status: 'done',
      date: '2026-12-09',
      tagIds: [],
      createdBy: 'kari',
      updatedBy: 'kari',
      createdAt: '2026-12-09T12:00:00.000Z',
      updatedAt: '2026-12-09T12:00:00.000Z',
      photos: [
        {
          id: 'photo-1',
          entityType: 'event',
          entityId: 'event-1',
          storagePath: 'event/event-1/photo.jpg',
          url: 'https://storage.example/photo.jpg?token=secret',
          caption: 'Our dinner',
          sortOrder: 0,
          createdBy: 'kari',
          createdAt: '2026-12-09T12:00:00.000Z',
        },
      ],
    },
  ],
  subjects: [],
  reviews: [],
  preferences: [],
  wishlist: [],
  tags: [],
};

describe('buildBackupPayload', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('embeds attachment and avatar bytes instead of transient URLs or bucket paths', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Blob(['image-bytes'], { type: 'image/jpeg' }))));
    const payload = await buildBackupPayload(
      data,
      { kari: profile('kari', 'https://storage.example/avatar.jpg?token=secret', 'avatar/kari/a.jpg'), emi: profile('emi') },
      '2026-12-09T12:30:00.000Z'
    );

    expect(payload.profiles.kari.avatar).toBe('data:image/jpeg;base64,aW1hZ2UtYnl0ZXM=');
    expect(payload.data.events[0].photos?.[0]).toMatchObject({
      id: 'photo-1',
      caption: 'Our dinner',
      dataUrl: 'data:image/jpeg;base64,aW1hZ2UtYnl0ZXM=',
    });
    expect(payload.data.events[0].photos?.[0]).not.toHaveProperty('url');
    expect(payload.data.events[0].photos?.[0]).not.toHaveProperty('storagePath');
    expect(JSON.stringify(payload)).not.toContain('token=secret');
  });

  it('fails the export instead of silently omitting an unavailable attachment', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('unavailable', { status: 403 })));

    await expect(buildBackupPayload(data, { kari: profile('kari'), emi: profile('emi') })).rejects.toThrow(
      'Could not include one or more photos in the backup.'
    );
  });

  it('fails the export when an avatar path exists but its image URL is unavailable', async () => {
    await expect(
      buildBackupPayload(data, {
        kari: profile('kari', undefined, 'avatar/kari/photo.jpg'),
        emi: profile('emi'),
      })
    ).rejects.toThrow('Could not include one or more photos in the backup.');
  });
});
