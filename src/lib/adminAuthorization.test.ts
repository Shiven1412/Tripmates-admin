import assert from 'node:assert/strict';
import test from 'node:test';
import { hasAdministratorRole } from './adminAuthorization.ts';

test('only the exact database ADMIN role grants admin UI access', () => {
  assert.equal(hasAdministratorRole('ADMIN'), true);
  assert.equal(hasAdministratorRole('USER'), false);
  assert.equal(hasAdministratorRole('TRAVEL_AGENT'), false);
  assert.equal(hasAdministratorRole(undefined), false);
  assert.equal(hasAdministratorRole(null), false);
  assert.equal(hasAdministratorRole('admin'), false);
});
