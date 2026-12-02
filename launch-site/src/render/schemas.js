/* The shape of every content file. A small dialect: type, required, properties, items, enum, maxLength, pattern. */
const str = (max) => ({ type: 'string', ...(max ? { maxLength: max } : {}) });
const parts = { type: 'object', required: ['lead', 'em'], properties: { kick: str(), lead: str(), em: str(), sub: str() } };
const block = { type: 'object', required: ['type'], properties: { type: { enum: ['paragraph', 'heading', 'quote', 'image', 'figure-ref', 'table', 'code', 'callout', 'download', 'divider'] } } };
const blocks = { type: 'array', items: block };
const seo = { type: 'object', required: ['title', 'description'], properties: { title: str(70), description: str(160) } };
const link = { type: 'object', required: ['label', 'target'], properties: { label: str(16), target: str() } };
/* a plate's statement: the second clause is set a step quieter */
const plate = { type: 'object', required: ['lead'], properties: { lead: str(90), rest: str(110) } };

export const SCHEMAS = {
  figures: { type: 'object', required: ['figures'], properties: { figures: { type: 'array', items: { type: 'object', required: ['key', 'label', 'display', 'source', 'locator', 'status'],
    properties: { key: { type: 'string', pattern: '^[a-z0-9_]+(\\.[a-z0-9_]+)*$' }, label: str(), display: str(), status: { enum: ['unverified', 'verified', 'retired'] }, details_pending: { type: 'array', items: str() } } } } } },
  settings: { type: 'object', required: ['nav', 'login_href', 'footer_attribution', 'footer_copyright', 'footer_car_alt', 'footer_links', 'data_trust', 'waitlist', 'analytics', 'indexing'],
    properties: { nav: { type: 'array', items: link }, footer_links: { type: 'array', items: link }, footer_copyright: str(60), footer_attribution: str(60), footer_car_alt: str(140), indexing: { type: 'boolean' }, login_href: { type: 'string', pattern: '^https://' },
      data_trust: { type: 'object', required: ['label', 'points'], properties: { headline: str(60), lead: str(300), points: { type: 'array', items: str(80) }, bodies: { type: 'array', items: str(400) } } },
      waitlist: { type: 'object', required: ['endpoint', 'open'], properties: { endpoint: str(), open: { type: 'boolean' } } } } },
  landing: { type: 'object', required: ['meta', 'hero', 'rel', 'tunnel', 'land', 'eye', 'paper', 'picture', 'stats', 'cove', 'sky', 'night', 'fin', 'cta', 'join', 'skip', 'floor'],
    properties: {
      meta: { type: 'object', required: ['title', 'description'], properties: { title: str(29), description: str(160) } },
      hero: { type: 'object', required: ['lead', 'title'], properties: { lead: str(36), title: { type: 'array', items: str(12), minItems: 2, maxItems: 2 } } },
      rel: { type: 'object', required: ['hadnt', 'scared', 'stakes', 'sanity', 'reliable', 'related'], properties: { hadnt: parts, scared: parts, stakes: parts, sanity: parts, reliable: parts, related: parts } },
      tunnel: { type: 'object', required: ['phrases'], properties: { phrases: { type: 'array', items: str(24), minItems: 7, maxItems: 7 } } },
      eye: { type: 'object', required: ['lines'], properties: { lines: { type: 'array', items: str(22), minItems: 4, maxItems: 4 } } },
      sky: { type: 'object', required: ['chrome'], properties: { chrome: { type: 'array', items: str(30), minItems: 2, maxItems: 2 } } },
      stats: { type: 'object', required: ['head', 'caption', 'figures', 'link'], properties: { figures: { type: 'array', minItems: 4, maxItems: 4, items: { type: 'object', required: ['key', 'top', 'sub', 'short', 'kind', 'read'], properties: { kind: { enum: ['recall', 'answers'] } } } } } },
      cta: { type: 'object', required: ['label'], properties: { label: str(21) } },
      skip: { type: 'object', required: ['enabled', 'label'], properties: { enabled: { type: 'boolean' }, label: str(16) } },
      floor: { type: 'object', required: ['statement', 'receipt', 'drawer'], properties: { label: str(24), statement: str(120), body: str(600) } },
    } },
  faq: { type: 'object', required: ['groups', 'page'], properties: { page: { type: 'object', required: ['title', 'seo'], properties: { title: str(60), seo, plate } }, groups: { type: 'array', items: { type: 'object', required: ['id', 'items'], properties: { id: { enum: ['product', 'benchmark'] },
    items: { type: 'array', items: { type: 'object', required: ['slug', 'question', 'answer'], properties: { slug: { type: 'string', pattern: '^[a-z0-9-]+$' }, question: str(140), answer: blocks } } } } } } } },
  research: { type: 'object', required: ['title', 'seo', 'lead', 'receipt'], properties: { title: str(24), seo, plate, lead: blocks } },
  essays: { type: 'object', required: ['title', 'seo', 'items'], properties: { title: str(24), seo, plate, items: { type: 'array', items: { type: 'object', required: ['slug', 'kicker', 'title', 'dek', 'status', 'body'],
    properties: { slug: { type: 'string', pattern: '^[a-z0-9-]+$' }, title: str(90), dek: str(200), status: { enum: ['published', 'forthcoming'] }, body: blocks } } } } },
  legal: { type: 'object', required: ['slug', 'title', 'body', 'updated', 'seo'], properties: { slug: { enum: ['terms', 'privacy'] }, body: blocks, seo } },
  whitepaper: { type: 'object', required: ['version', 'date', 'status', 'title', 'authors', 'abstract', 'body'], properties: { status: { enum: ['current', 'superseded'] }, abstract: blocks, body: blocks, authors: { type: 'array', items: str() } } },
};

export function validate(value, schema, path = '$', errors = []) {
  if (schema.enum) { if (!schema.enum.includes(value)) errors.push(`${path}: "${value}" is not one of ${schema.enum.join(', ')}`); return errors; }
  if (schema.type === 'string') {
    if (typeof value !== 'string') errors.push(`${path}: expected text`);
    else {
      if (schema.maxLength && [...value.replace(/\|/g, '')].length > schema.maxLength) errors.push(`${path}: ${[...value].length} characters, limit ${schema.maxLength}`);
      if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(`${path}: "${value}" does not match ${schema.pattern}`);
    }
  } else if (schema.type === 'boolean') { if (typeof value !== 'boolean') errors.push(`${path}: expected true or false`); }
  else if (schema.type === 'array') {
    if (!Array.isArray(value)) { errors.push(`${path}: expected a list`); return errors; }
    if (schema.minItems != null && value.length < schema.minItems) errors.push(`${path}: ${value.length} items, needs at least ${schema.minItems}`);
    if (schema.maxItems != null && value.length > schema.maxItems) errors.push(`${path}: ${value.length} items, at most ${schema.maxItems}`);
    if (schema.items) value.forEach((v, i) => validate(v, schema.items, `${path}[${i}]`, errors));
  } else if (schema.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) { errors.push(`${path}: expected an object`); return errors; }
    for (const k of schema.required || []) if (value[k] === undefined || value[k] === null) errors.push(`${path}.${k}: missing`);
    for (const [k, s] of Object.entries(schema.properties || {})) if (value[k] !== undefined && value[k] !== null) validate(value[k], s, `${path}.${k}`, errors);
  }
  return errors;
}
