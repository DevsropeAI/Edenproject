import 'server-only';
import {cookies} from 'next/headers';

export const teamBoardCookie = 'eden_project_team_session';
export const teamBoardPath = '/project-management';

export async function teamSessionToken() {
  const token = (await cookies()).get(teamBoardCookie)?.value;
  return /^[a-f0-9]{64}$/.test(token ?? '') ? token : null;
}

export async function teamRequest(path, {method = 'GET', token, body} = {}) {
  const base = (process.env.EDEN_API_URL || 'http://127.0.0.1:3001/api').replace(/\/$/, '');
  const response = await fetch(base + path, {
    method, cache: 'no-store', signal: AbortSignal.timeout(15000),
    headers: {
      ...(token ? {Authorization: 'Bearer ' + token} : {}),
      ...(body ? {'Content-Type': 'application/json'} : {}),
    },
    ...(body ? {body: JSON.stringify(body)} : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw Object.assign(Error(data?.message || 'Could not reach the team workspace. Try again.'), {status: response.status});
  }
  return data;
}

export async function readBoardMember(data) {
  const token = await teamSessionToken();
  if (!token) return null;
  try {
    const workspace = await teamRequest('/contractor-workspace', {token});
    const {account} = workspace;
    if (account?.role !== 'team_member') return null;
    const visibleIds = new Set(data.tasks.filter(task => task.assigneeId === account.id).map(task => task.id));
    const tasks = workspace.records.flatMap(record => record.tasks)
      .filter(task => visibleIds.has(task.id))
      .map(({id, instructions}) => ({id, instructions}));
    return {id: account.id, name: account.name, tasks};
  } catch {
    return null;
  }
}
