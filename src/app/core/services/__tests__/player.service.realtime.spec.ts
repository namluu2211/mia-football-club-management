/* eslint-disable @typescript-eslint/no-explicit-any */
// PlayerService must keep the list in sync with Firebase while the app is open
// (this replaces the removed manual "Đồng bộ Firebase" button).
jest.mock('../../../config/firebase.config', () => ({ firebaseApp: {}, isFirebaseConfigValid: true }));
jest.mock('../../../services/firebase-database', () => ({ getRealtimeDatabase: jest.fn() }));

import { PlayerService } from '../player.service';
import { getRealtimeDatabase } from '../../../services/firebase-database';

interface SnapshotLike { exists: () => boolean; val: () => any }
const snap = (data: Record<string, unknown> | null): SnapshotLike => ({ exists: () => data !== null, val: () => data });

const rec = (id: string, firstName: string, extra: Record<string, unknown> = {}) => ({
  id, firstName, lastName: '', position: 'Tiền vệ', avatar: 'assets/images/default-avatar.svg',
  height: 170, weight: 65, dateOfBirth: '1990-01-01', notes: '', ...extra
});

describe('PlayerService realtime sync', () => {
  let service: PlayerService;
  let push: (s: SnapshotLike) => void;      // simulates Firebase delivering a snapshot
  let initialPlayers: Record<string, unknown> | null;
  const unsubscribe = jest.fn();
  const onValue = jest.fn();
  const api = {
    ref: jest.fn((_db: unknown, path: string) => ({ path })),
    get: jest.fn(async () => snap(initialPlayers)),
    onValue,
    update: jest.fn(async () => undefined),
    set: jest.fn(async () => undefined),
    remove: jest.fn(async () => undefined)
  };
  const settle = () => new Promise(resolve => setTimeout(resolve, 30));
  const names = () => service.getAllPlayers().map(p => p.firstName).sort();

  beforeEach(async () => {
    initialPlayers = { a: rec('a', 'An'), b: rec('b', 'Bình') };
    onValue.mockReset();
    unsubscribe.mockReset();
    onValue.mockImplementation((_ref: unknown, cb: (s: SnapshotLike) => void) => { push = cb; return unsubscribe; });
    (getRealtimeDatabase as jest.Mock).mockResolvedValue({ api, db: {} });
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    localStorage.clear();
    service = new PlayerService();
    await settle();
  });
  afterEach(() => jest.restoreAllMocks());

  it('loads the list on start and then starts listening to /players', () => {
    expect(names()).toEqual(['An', 'Bình']);
    expect(onValue).toHaveBeenCalledTimes(1);
    expect(api.ref).toHaveBeenCalledWith(expect.anything(), 'players');
  });

  it('shows a player added from another device without any manual refresh', () => {
    push(snap({ a: rec('a', 'An'), b: rec('b', 'Bình'), c: rec('c', 'Cường') }));
    expect(names()).toEqual(['An', 'Bình', 'Cường']);
  });

  it('shows an avatar changed from another device', () => {
    push(snap({ a: rec('a', 'An', { avatar: 'data:image/webp;base64,AAAA' }), b: rec('b', 'Bình') }));
    expect(service.getPlayerById('a')?.avatar).toBe('data:image/webp;base64,AAAA');
  });

  it('removes a player deleted from another device', () => {
    push(snap({ a: rec('a', 'An') }));
    expect(names()).toEqual(['An']);
  });

  it('does not re-emit when the snapshot matches what is already shown (own write echoed back)', () => {
    const emissions: number[] = [];
    const sub = service.players$.subscribe(list => emissions.push(list.length));
    emissions.length = 0; // ignore the replay of the current value
    push(snap({ a: rec('a', 'An'), b: rec('b', 'Bình') }));
    push(snap({ b: rec('b', 'Bình'), a: rec('a', 'An') })); // same data, different key order
    sub.unsubscribe();
    expect(emissions).toEqual([]);
  });

  it('keeps the list when Firebase reports /players empty before it ever had data (legacy root fallback)', async () => {
    // start with a database that has no /players node: nothing was loaded from it
    initialPlayers = null;
    localStorage.clear();
    const legacy = new PlayerService();
    await settle();
    expect(legacy.getAllPlayers().length).toBe(0);
    push(snap(null));
    expect(legacy.getAllPlayers().length).toBe(0); // no crash, nothing wiped
  });

  it('empties the list when every player really was deleted remotely', () => {
    push(snap(null));
    expect(service.getAllPlayers()).toEqual([]);
  });

  it('attaches only one listener even if the list is refreshed again', async () => {
    await service.refreshPlayers();
    await service.refreshPlayers();
    await settle();
    expect(onValue).toHaveBeenCalledTimes(1);
  });

  it('survives a listener that fails to attach (list still loads, no crash)', async () => {
    onValue.mockImplementation(() => { throw new Error('boom'); });
    localStorage.clear();
    const s = new PlayerService();
    await settle();
    expect(s.getAllPlayers().length).toBe(2);
  });
});
