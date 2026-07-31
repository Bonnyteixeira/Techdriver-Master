import { deterministicUuid } from './deterministic-uuid.util';

describe('deterministicUuid (achado real — royalties reference_id)', () => {
  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it('gera um UUID v4-formatado válido', () => {
    expect(deterministicUuid('royalty-tenant-1-2026-07')).toMatch(UUID_REGEX);
  });

  it('é determinístico — mesma entrada sempre gera o mesmo UUID', () => {
    const a = deterministicUuid('royalty-tenant-1-2026-07');
    const b = deterministicUuid('royalty-tenant-1-2026-07');
    expect(a).toBe(b);
  });

  it('entradas diferentes geram UUIDs diferentes', () => {
    const a = deterministicUuid('royalty-tenant-1-2026-07');
    const b = deterministicUuid('royalty-tenant-1-2026-08');
    expect(a).not.toBe(b);
  });
});
