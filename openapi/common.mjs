export const integer = { type: 'integer' };
export const string = { type: 'string' };
export const boolean = { type: 'boolean' };
export const ref = name => ({ $ref: `#/components/schemas/${name}` });
export const array = items => ({ type: 'array', items });
export const object = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required });

// PHP serializes an empty map or one with keys 0, 1, … in order as a JSON array.
export const keyed = value => ({ type: ['object', 'array'], minProperties: 1, additionalProperties: value, items: value });

export const json = (schema, example) => ({ content: { 'application/json': { schema, example } } });
export const body = (schema, example) => ({ required: true, ...json(schema, example) });
export const response = (description, schema, example) => ({ description, ...json(schema, example) });
export const accepted = description => response(description, { type: 'object', maxProperties: 0 }, {});
export const error = (description, message) => response(description, ref('Error'), message ? { message } : undefined);
const fieldError = (field, message) => ({ message, errors: { [field]: [message] } });
export const validation = (description, field, message) => response(description, ref('ValidationError'), fieldError(field, message));

// Some operations return 422 both for invalid fields and for a resource in the wrong state.
export const validationOrError = (description, field, message) => response(description, ref('UnprocessableEntity'), field ? fieldError(field, message) : { message });

export const subscription = error('The active team needs a current Ymir subscription.');
export const noBody = validation('Send no request body. Ymir rejects unexpected fields.', 'force', 'The force field is prohibited.');

export const userExample = { id: 7, name: 'Alex Morgan', email: 'alex@example.com' };
export const teamExample = { id: 3, name: 'Field Notes', owner: userExample };
export const providerExample = { id: 5, name: 'Studio', status: 'connected', authentication: { method: 'assume_role' }, team: teamExample };
export const networkExample = { id: 8, name: 'Studio', region: 'us-east-1', status: 'available', has_nat_gateway: false };
