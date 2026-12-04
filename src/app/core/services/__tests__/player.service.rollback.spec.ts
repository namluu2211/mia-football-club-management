/* eslint-disable @typescript-eslint/no-explicit-any */
// Failed remote writes must not leave an unsaved change on screen (previously the UI looked saved until reload).
jest.mock('../../../config/firebase.config', () => ({ firebaseApp: {}, isFirebaseConfigValid: true }));
jest.mock('../../../services/firebase-database', () => ({ getRealtimeDatabase: jest.fn() }));

import { PlayerService } from '../player.service';
import { getRealtimeDatabase } from '../../../services/firebase-database';

const control = { failWrites: false };
const writeOp = jest.fn(async () => {
  if (control.failWrites) throw new Error('PERMISSION_DENIED: Permission denied');
});
const fakeApi = {
  ref: jest.fn((_db: unknown, path: string) => ({ path })),
  get: jest.fn(async () => ({ exists: () => false, val: () => null })),
  onValue: jest.fn(() => () => undefined),
  update: writeOp,
  set: writeOp,
  remove: writeOp
};

const newPlayer = (name: string) => ({
  firstName: name, lastName: '', position: 'Tiền vệ', avatar: 'assets/images/default-avatar.svg',
  height: 170, weight: 65, dateOfBirth: '1990-01-01', notes: ''
}) as any;

describe('PlayerService: failed remote writes are rolled back', () => {
  let service: PlayerService;
  const settle = () => new Promise(resolve => setTimeout(resolve, 20));

  beforeEach(async () => {
    control.failWrites = false;
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    (getRealtimeDatabase as jest.Mock).mockResolvedValue({ api: fakeApi, db: {} });
    localStorage.clear();
    service = new PlayerService();
    await settle();
  });
  afterEach(() => jest.restoreAllMocks());

  it('keeps a created player when the write succeeds', async () => {
    const created = await service.createPlayer(newPlayer('An'));
    expect(service.getPlayerById(created.id)?.firstName).toBe('An');
  });

  it('does not keep a created player when the write is denied', async () => {
    const before = service.getAllPlayers().length;
    control.failWrites = true;
    await expect(service.createPlayer(newPlayer('Bình'))).rejects.toThrow('PERMISSION_DENIED');
    expect(service.getAllPlayers().length).toBe(before);
  });

  it('restores the previous avatar when an update is denied', async () => {
    const created = await service.createPlayer(newPlayer('Cường'));
    const originalAvatar = created.avatar;

    control.failWrites = true;
    await expect(service.updatePlayer(created.id, { avatar: 'data:image/png;base64,AAAA' })).rejects.toThrow('PERMISSION_DENIED');

    expect(service.getPlayerById(created.id)?.avatar).toBe(originalAvatar);
  });

  it('applies an update when the write succeeds', async () => {
    const created = await service.createPlayer(newPlayer('Dũng'));
    await service.updatePlayer(created.id, { avatar: 'data:image/png;base64,AAAA' });
    expect(service.getPlayerById(created.id)?.avatar).toBe('data:image/png;base64,AAAA');
  });

  it('restores a player when the remote delete is denied', async () => {
    const created = await service.createPlayer(newPlayer('Em'));
    control.failWrites = true;
    await expect(service.deletePlayer(created.id)).rejects.toThrow('PERMISSION_DENIED');
    expect(service.getPlayerById(created.id)?.firstName).toBe('Em');
  });
});
