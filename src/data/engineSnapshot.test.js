import {describe,it,expect} from 'vitest';
import {normalizeSnapshot} from './engineSnapshot.js';
const now=Date.parse('2026-12-03T20:00:00Z');
const row={sport:'nfl',event_id:'1',pregame_verified:true,start_utc:'2026-12-04T01:00:00Z',away_team:'A',home_team:'B',p_home:.6,p_away:.4,p_draw:0,away_score:20,home_score:24};
const packet=forecasts=>({generated_at_utc:'2026-12-03T19:00:00Z',forecasts});
describe('engine snapshot validation',()=>{
it('maps valid rows',()=>expect(normalizeSnapshot(packet([row]),now).rows[0]).toMatchObject({sport:'NFL',pHome:.6,source:'engine',verified:true}));
it('deduplicates',()=>expect(normalizeSnapshot(packet([row,row]),now).rows.length).toBe(1));
it('rejects stale snapshots',()=>expect(()=>normalizeSnapshot({...packet([row]),generated_at_utc:'2026-12-01T00:00:00Z'},now)).toThrow());
it('rejects invalid probabilities',()=>expect(()=>normalizeSnapshot(packet([{...row,p_home:.9}]),now)).toThrow());
it('rejects started games',()=>expect(()=>normalizeSnapshot(packet([{...row,start_utc:'2026-12-03T19:00:00Z'}]),now)).toThrow());
it('allows empty current slate',()=>expect(normalizeSnapshot(packet([]),now).rows).toEqual([]));
});