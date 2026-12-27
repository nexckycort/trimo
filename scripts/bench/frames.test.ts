import { Database } from 'bun:sqlite'
import { expect, test } from 'bun:test'

test('frame rate includes the final interval and excludes pauses', async () => {
  using db = new Database(':memory:')
  db.run(`
    CREATE TABLE process AS SELECT 1 upid, 2 pid, 'com.vornway.trimo2' name;
    CREATE TABLE thread AS SELECT 1 upid, 2 tid, 3 utid;
    CREATE TABLE thread_track AS SELECT 3 utid, 4 id;
    CREATE TABLE slice AS SELECT 4 track_id, 'eglSwapBuffers' name, column1 ts
      FROM (VALUES (0), (20000000), (40000000), (1040000000), (1060000000));
  `)
  const sql = await Bun.file(new URL('./frames.sql', import.meta.url)).text()
  expect(db.query(sql).get()).toMatchObject({
    frames: 3,
    span_s: 0.06,
    fps: 50,
  })
})
