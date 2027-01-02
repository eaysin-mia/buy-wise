import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { MeRepository } from '../repositories/me.repository.js';

function makePreferenceDoc(overrides: { readonly webPush: boolean }) {
  const now = new Date('2026-01-01T00:00:00.000Z');
  return {
    _id: new Types.ObjectId('507f1f77bcf86cd799439011'),
    userId: 'user-1',
    preferredBrandIds: [],
    avoidedBrandIds: [],
    notifications: {
      email: true,
      webPush: overrides.webPush,
      inApp: true,
    },
    createdAt: now,
    updatedAt: now,
  };
}

function createRepoWithMockedModel(doc: ReturnType<typeof makePreferenceDoc>) {
  const exec = vi.fn().mockResolvedValue(doc);
  const findOneAndUpdate = vi.fn().mockReturnValue({ exec });
  const preferenceModel = { findOneAndUpdate };
  const savedModel = {};
  const repo = new MeRepository(preferenceModel as never, savedModel as never);
  return { repo, findOneAndUpdate };
}

describe('MeRepository.upsertPreference', () => {
  it('persists notifications.webPush when true', async () => {
    const { repo, findOneAndUpdate } = createRepoWithMockedModel(
      makePreferenceDoc({ webPush: true }),
    );

    const result = await repo.upsertPreference('user-1', {
      notifications: { email: true, webPush: true, inApp: true },
    });

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { userId: 'user-1' },
      expect.objectContaining({
        $set: expect.objectContaining({
          notifications: { email: true, webPush: true, inApp: true },
        }),
      }),
      { upsert: true, returnDocument: 'after' },
    );
    expect(result.notifications.webPush).toBe(true);
  });

  it('persists notifications.webPush when false', async () => {
    const { repo, findOneAndUpdate } = createRepoWithMockedModel(
      makePreferenceDoc({ webPush: false }),
    );

    const result = await repo.upsertPreference('user-1', {
      notifications: { email: true, webPush: false, inApp: true },
    });

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { userId: 'user-1' },
      expect.objectContaining({
        $set: expect.objectContaining({
          notifications: { email: true, webPush: false, inApp: true },
        }),
      }),
      { upsert: true, returnDocument: 'after' },
    );
    expect(result.notifications.webPush).toBe(false);
  });
});
