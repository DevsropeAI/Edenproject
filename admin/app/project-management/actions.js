'use server';

import {cookies} from 'next/headers';
import {revalidatePath} from 'next/cache';
import {adminRequest} from '../admin-api';
import {teamBoardCookie, teamBoardPath, teamRequest, teamSessionToken} from './team-session';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export async function signInToBoard(form) {
  const email = form.get('email');
  const password = form.get('password');
  if (typeof email !== 'string' || !email.trim() || email.length > 254 ||
      typeof password !== 'string' || !password || password.length > 256) {
    return {ok: false, message: 'Enter your team email and password.'};
  }
  try {
    const {user, token} = await teamRequest('/auth/login', {method: 'POST', body: {email, password}});
    if (user?.role !== 'team_member') {
      if (token) await teamRequest('/auth/logout', {method: 'POST', token}).catch(() => {});
      return {ok: false, message: 'Sign in with your team member account.'};
    }
    if (!/^[a-f0-9]{64}$/.test(token ?? '')) return {ok: false, message: 'Could not start a team session.'};
    (await cookies()).set(teamBoardCookie, token, {
      path: teamBoardPath, httpOnly: true, sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production', maxAge: 8 * 60 * 60,
    });
    revalidatePath(teamBoardPath);
    return {ok: true};
  } catch (error) {
    return {ok: false, message: error.message || 'Could not sign in.'};
  }
}

export async function signOutOfBoard() {
  const token = await teamSessionToken();
  if (token) await teamRequest('/auth/logout', {method: 'POST', token}).catch(() => {});
  (await cookies()).set(teamBoardCookie, '', {path: teamBoardPath, maxAge: 0});
  revalidatePath(teamBoardPath);
}

export async function completeBoardTask(taskId) {
  if (typeof taskId !== 'string' || !uuid.test(taskId)) return {ok: false, message: 'Task unavailable.'};
  const token = await teamSessionToken();
  if (!token) return {ok: false, message: 'Sign in as a team member.'};
  try {
    const board = await adminRequest('/project-management');
    const task = board.tasks.find(task => task.id === taskId);
    if (!task || !uuid.test(task.projectId)) return {ok: false, message: 'This task is unavailable on the shared board.'};
    // The backend checks the member session, project membership and current assignee.
    await teamRequest('/contractor-workspace/team-' + task.projectId + '/tasks/' + taskId + '/complete', {method: 'POST', token});
    revalidatePath(teamBoardPath);
    return {ok: true};
  } catch (error) {
    return {ok: false, message: error.status === 401 ? 'Your session expired. Sign in again.' : error.message || 'Could not complete the task.'};
  }
}
