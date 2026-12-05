import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_CONFIG,
  currentWorkspaceId,
  isDefaultConfig,
  normalizeConfig,
  parseConfig,
  recentSessions,
  searchSessions,
  serializeConfig,
  toggleEntry,
  visibleEntries,
  workspaceItems,
  workspaceSessions,
  panelEntryLabel,
  SESSION_SCOPES,
  nextScope,
} from './src/model.ts';

test('fresh Glint shows the six entries in sidebar order', () => {
  assert.deepEqual(visibleEntries(parseConfig(null)), ['new', 'panels', 'workspaces', 'account', 'sessions', 'preferences']);
});

test('a stored search entry from an older release is dropped', () => {
  const config = parseConfig('{"entries":{"search":true},"entryOrder":["search","new"]}');
  assert.deepEqual(visibleEntries(config), ['new', 'panels', 'workspaces', 'account', 'sessions', 'preferences']);
});

test('stored visibility includes account and can be toggled', () => {
  const config = parseConfig('{"entries":{"new":false,"panels":false,"workspaces":false,"account":false,"sessions":false,"preferences":false}}');
  assert.deepEqual(visibleEntries(config), []);
  assert.deepEqual(visibleEntries(toggleEntry(config, 'account')), ['account']);
  assert.deepEqual(visibleEntries(toggleEntry(parseConfig(null), 'preferences')), ['new', 'panels', 'workspaces', 'account', 'sessions']);
});

test('mode and the separate dock and button placements round-trip', () => {
  const config = { ...DEFAULT_CONFIG, mode: 'fan', dock: { x: 180, y: 500, edge: 'bottom' }, button: { x: 12, y: 42, edge: 'left' } };
  assert.deepEqual(parseConfig(serializeConfig(config)), config);
  assert.equal(isDefaultConfig(config), false);
  assert.equal(normalizeConfig({ mode: 'invalid', dock: { x: Infinity, y: 8, edge: 'free' } }).dock, undefined);
  assert.deepEqual(parseConfig('invalid JSON'), DEFAULT_CONFIG);
});

test('search can find older sessions by workspace name before its result limit', () => {
  const byId = { old: { displayTitle: 'Notes', updatedAt: 1 } };
  for (let index = 2; index < 30; index += 1) byId[index] = { displayTitle: 'Unrelated', updatedAt: index };
  const workspaces = { items: [{ workspaceId: 'w', title: 'ACME', sessionIds: ['old'] }] };
  assert.deepEqual(searchSessions({ byId }, workspaces, ' acme ').map(row => row.id), ['old']);
});

test('archived sessions are listed only when the archived scope is asked for', () => {
  const byId = { live: { displayTitle: 'Live', updatedAt: 2 }, gone: { displayTitle: 'Gone', updatedAt: 1 } };
  const workspaces = { archivedSessionIds: ['gone'], pinnedSessionIds: ['live'] };
  assert.deepEqual(recentSessions({ byId }, workspaces).map(row => row.id), ['live']);
  assert.deepEqual(recentSessions({ byId }, workspaces, 12, undefined, 'archived').map(row => row.id), ['gone']);
  assert.deepEqual(recentSessions({ byId }, workspaces, 12, undefined, 'all').map(row => row.id), ['live', 'gone']);
  assert.deepEqual(recentSessions({ byId }, workspaces)[0].pinned, true);
});

test('workspaces prefer the stored title and fall back to the folder name', () => {
  const items = workspaceItems({
    items: [
      { workspaceId: 'a', title: '宿主项目', path: '/work/dsh' },
      { workspaceId: 'b', path: '/work/report' },
      { workspaceId: 'c' },
    ],
  });
  assert.deepEqual(items.map(item => item.label), ['宿主项目', 'report', '未命名工作区']);
});

test('duplicate workspace labels are disambiguated by path', () => {
  const items = workspaceItems({
    items: [
      { workspaceId: 'a', title: 'client', path: '/work/acme/client' },
      { workspaceId: 'b', title: 'client', path: '/work/other/client' },
      { workspaceId: 'c', title: 'solo', path: '/work/solo' },
    ],
  });
  assert.deepEqual(items.map(item => item.label), [
    'client · /work/acme/client',
    'client · /work/other/client',
    'solo',
  ]);
});

test('recent sessions drop archived rows and sort by activity', () => {
  const sessions = {
    byId: {
      s1: { id: 's1', displayTitle: '旧会话', updatedAt: 10 },
      s2: { id: 's2', displayTitle: '新会话', updatedAt: 30 },
      s3: { id: 's3', displayTitle: '归档', updatedAt: 99 },
      s4: { updatedAt: 20 },
    },
  };
  const workspaces = {
    items: [
      { workspaceId: 'w1', title: '项目甲', path: '/w/a', sessionIds: ['s1', 's2'] },
    ],
    archivedSessionIds: ['s3'],
  };
  const rows = recentSessions(sessions, workspaces);
  assert.deepEqual(rows.map(row => row.id), ['s2', 's4', 's1']);
  assert.deepEqual(rows.map(row => row.workspace), ['项目甲', '未分组', '项目甲']);
  assert.equal(rows[1].title, '未命名会话');
});

test('recent sessions honour the requested limit', () => {
  const byId = {};
  for (let index = 0; index < 30; index += 1) {
    byId[`s${index}`] = { id: `s${index}`, displayTitle: `会话 ${index}`, updatedAt: index };
  }
  assert.equal(recentSessions({ byId }, { items: [] }, 5).length, 5);
  assert.equal(recentSessions({ byId }, { items: [] }, 0).length, 0);
  assert.equal(recentSessions(undefined, undefined).length, 0);
});

test('the current workspace follows the session shown in the main view', () => {
  const sessions = {
    byId: {
      s1: { id: 's1', retainedBy: { mainView: 0 } },
      s2: { id: 's2', retainedBy: { mainView: 1 } },
    },
  };
  const workspaces = {
    items: [
      { workspaceId: 'w1', path: '/w/a', sessionIds: ['s1'] },
      { workspaceId: 'w2', path: '/w/b', sessionIds: ['s2'] },
    ],
  };
  assert.equal(currentWorkspaceId(sessions, workspaces), 'w2');
  assert.equal(currentWorkspaceId({ byId: { s1: { id: 's1' } } }, workspaces), undefined);
  assert.equal(currentWorkspaceId(undefined, undefined), undefined);
});

test('the panel entry borrows the host panel label and falls back when none is registered', () => {
  assert.equal(panelEntryLabel([{ id: 'plugins', label: '插件' }], '面板插件'), '插件');
  assert.equal(panelEntryLabel([], '面板插件'), '面板插件');
  assert.equal(panelEntryLabel([{ id: 'plugins', label: '  ' }], '面板插件'), '面板插件');
});


test('workspace sessions exclude archived and unrelated sessions and keep activity order', async () => {
  const model = await import('./src/model.ts');
  const workspaces = { items: [{ workspaceId: 'one', sessionIds: ['old', 'new', 'archived'] }], archivedSessionIds: ['archived'] };
  const sessions = { byId: { old: { updatedAt: 3 }, new: { updatedAt: 5 }, archived: { updatedAt: 10 }, unrelated: { updatedAt: 20 } } };
  assert.deepEqual(model.workspaceSessions(sessions, workspaces, 'one').map(row => row.id), ['new', 'old']);
  assert.deepEqual(model.workspaceSessions(sessions, workspaces, 'missing'), []);
});

test('session scope cycles active, archived, all', () => {
  assert.deepEqual(SESSION_SCOPES, ['active', 'archived', 'all'])
  assert.equal(nextScope('active'), 'archived')
  assert.equal(nextScope('archived'), 'all')
  assert.equal(nextScope('all'), 'active')
})

test('workspace drill lists archived sessions on the archived scope', () => {
  const sessions = { byId: {
    a: { id: 'a', displayTitle: 'Live', retainedBy: { mainView: 1 } },
    b: { id: 'b', displayTitle: 'Old', retainedBy: { mainView: 0 } },
  } }
  const workspaces = { items: [{ workspaceId: 'w', title: 'W', sessionIds: ['a', 'b'] }], archivedSessionIds: ['b'] }
  assert.deepEqual(workspaceSessions(sessions, workspaces, 'w').map(row => row.id), ['a'])
  assert.deepEqual(workspaceSessions(sessions, workspaces, 'w', undefined, 'archived').map(row => row.id), ['b'])
  assert.deepEqual(workspaceSessions(sessions, workspaces, 'w', undefined, 'all').map(row => row.id).sort(), ['a', 'b'])
})
