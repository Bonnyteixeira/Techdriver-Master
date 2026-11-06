import { Endpoints } from '@core/api/endpoints';
import { driverService } from './driver.service';

jest.mock('@core/api/axios', () => ({ api: { post: jest.fn() } }));

describe('DOC-11 — driver.service sem rotas inexistentes', () => {
  it('só expõe o status online (o resto apontava para /rides e /drivers/me, que não existem)', () => {
    expect(Object.keys(driverService)).toEqual(['setOnlineStatus']);
    const e = Endpoints as Record<string, unknown>;
    for (const morta of ['RIDE_ACCEPT', 'RIDE_START', 'RIDE_COMPLETE', 'DRIVER_CHARGING_MODEL', 'DRIVER_DOCUMENTS']) {
      expect(e[morta]).toBeUndefined();
    }
  });
});
