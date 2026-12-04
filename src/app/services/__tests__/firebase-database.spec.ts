import type { FirebaseApp } from 'firebase/app';

jest.mock('firebase/database', () => ({ getDatabase: jest.fn() }));
jest.mock('../../config/firebase.config', () => ({
  firebaseConfig: { databaseURL: 'https://test-default-rtdb.example.firebasedatabase.app' }
}));

import { getDatabase } from 'firebase/database';
import { getRealtimeDatabase } from '../firebase-database';

const mockGetDatabase = getDatabase as unknown as jest.Mock;
const makeApp = (name: string) => ({ name }) as unknown as FirebaseApp;

describe('getRealtimeDatabase', () => {
  beforeEach(() => {
    mockGetDatabase.mockReset();
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('creates the database with the configured URL', async () => {
    const db = { id: 'db' };
    mockGetDatabase.mockReturnValue(db);
    const app = makeApp('a');

    const result = await getRealtimeDatabase(app);

    expect(result.db).toBe(db);
    expect(mockGetDatabase).toHaveBeenCalledWith(app, 'https://test-default-rtdb.example.firebasedatabase.app');
  });

  it('returns the same instance for repeated and concurrent calls (no second getDatabase)', async () => {
    mockGetDatabase.mockReturnValue({ id: 'db' });
    const app = makeApp('b');

    const [first, second] = await Promise.all([getRealtimeDatabase(app), getRealtimeDatabase(app)]);
    const third = await getRealtimeDatabase(app);

    expect(first.db).toBe(second.db);
    expect(third.db).toBe(first.db);
    expect(mockGetDatabase).toHaveBeenCalledTimes(1);
  });

  it('falls back to the default instance when an explicit URL is rejected', async () => {
    const db = { id: 'fallback' };
    mockGetDatabase.mockImplementationOnce(() => { throw new Error('URL rejected'); }).mockImplementationOnce(() => db);
    const app = makeApp('c');

    const result = await getRealtimeDatabase(app);

    expect(result.db).toBe(db);
    expect(mockGetDatabase).toHaveBeenNthCalledWith(2, app);
  });

  it('does not cache failures: a later call can succeed', async () => {
    const app = makeApp('d');
    mockGetDatabase.mockImplementation(() => { throw new Error('boom'); });
    await expect(getRealtimeDatabase(app)).rejects.toThrow('boom');

    const db = { id: 'recovered' };
    mockGetDatabase.mockReset();
    mockGetDatabase.mockReturnValue(db);
    await expect(getRealtimeDatabase(app)).resolves.toMatchObject({ db });
  });

  it('keeps separate instances per app', async () => {
    mockGetDatabase.mockImplementation((app: FirebaseApp) => ({ owner: app.name }));
    const one = await getRealtimeDatabase(makeApp('e1'));
    const two = await getRealtimeDatabase(makeApp('e2'));
    expect(one.db).not.toBe(two.db);
  });
});
