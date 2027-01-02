import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { BrandRepository } from '../repositories/brand/brand.repository.js';

function createBrandRepoMock(docs: unknown[] = []) {
  const exec = vi.fn().mockResolvedValue(docs);
  const lean = vi.fn().mockReturnValue({ exec });
  const limit = vi.fn().mockReturnValue({ lean });
  const sort = vi.fn().mockReturnValue({ limit });
  const find = vi.fn().mockReturnValue({ sort });

  const findOneExec = vi.fn().mockResolvedValue(null);
  const findOneLean = vi.fn().mockReturnValue({ exec: findOneExec });
  const findOneSession = vi.fn().mockReturnValue({ lean: findOneLean });
  const findOne = vi.fn().mockReturnValue({ session: findOneSession });

  const repo = new BrandRepository({ find, findOne } as never);
  return { repo, find, findOne };
}

describe('BrandRepository', () => {
  it('filters findMany to ACTIVE brands only', async () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const { repo, find } = createBrandRepoMock([
      {
        _id: new Types.ObjectId('507f1f77bcf86cd799439011'),
        name: 'Sony',
        normalizedName: 'sony',
        slug: 'sony',
        aliases: [],
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const res = await repo.findMany({ limit: 50 });

    expect(find).toHaveBeenCalledWith({ status: 'ACTIVE' });
    expect(res.items).toHaveLength(1);
    expect(res.items[0]?.name).toBe('Sony');
  });

  it('queries ACTIVE brands by normalizedName or alias in findByNormalizedNameOrAlias', async () => {
    const { repo, findOne } = createBrandRepoMock();

    await repo.findByNormalizedNameOrAlias('sony', 'SONY');

    expect(findOne).toHaveBeenCalledWith({
      status: 'ACTIVE',
      $or: [{ normalizedName: 'sony' }, { aliases: 'SONY' }],
    });
  });
});
