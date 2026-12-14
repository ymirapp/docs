import { array, body, error, integer, object, ref, response, string, teamExample, validation } from './common.mjs';

export const schemas = {
  Team: object({ id: integer, name: string, owner: ref('User') }),
};

export const paths = {
  '/teams': {
    get: {
      operationId: 'getTeams',
      summary: 'List teams',
      responses: {
        200: response('Returns all the teams you belong to.', array(ref('Team')), [teamExample]),
      },
    },
    post: {
      operationId: 'createTeam',
      summary: 'Create a team',
      requestBody: body({
        ...object({ name: { ...string, minLength: 1, maxLength: 255 } }),
        additionalProperties: false,
      }, { name: teamExample.name }),
      responses: {
        201: response('Returns the new team with you as its owner.', ref('Team'), teamExample),
        422: validation('Send only a team name of up to 255 characters.', 'name', 'The name field is required.'),
      },
    },
  },
  '/teams/active': {
    get: {
      operationId: 'getActiveTeam',
      summary: 'Get the active team',
      responses: {
        200: response('Returns your active team on the Ymir dashboard.', ref('Team'), teamExample),
        403: error('You must belong to the active team.'),
      },
    },
  },
  '/teams/{team}': {
    get: {
      operationId: 'getTeam',
      summary: 'Get a team',
      responses: {
        200: response('Returns the team with the specified ID.', ref('Team'), teamExample),
        403: error('You must belong to the team.'),
      },
    },
  },
};
