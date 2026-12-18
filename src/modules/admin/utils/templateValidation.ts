const TEMPLATE_VAR_PLACEHOLDER_REGEX = /^\{\{\s*[A-Z0-9_]+\s*\}\}$/;
const IMG_SRC_REGEX =
  /<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
const SCRIPT_TAG_REGEX = /<script\b/i;

const PRIVATE_OR_LOCAL_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  '[::1]',
]);

const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const isPublicHttpsUrl = (rawUrl: string): boolean => {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || PRIVATE_OR_LOCAL_HOSTS.has(host)) return false;
    if (host.endsWith('.local')) return false;
    return true;
  } catch {
    return false;
  }
};

export const isAllowedEmailImageSrc = (rawSrc: string): boolean => {
  const trimmed = rawSrc.trim();
  if (!trimmed) return false;
  if (TEMPLATE_VAR_PLACEHOLDER_REGEX.test(trimmed)) return true;
  return isPublicHttpsUrl(trimmed);
};

export const findInvalidEmailImageSources = (html: string): string[] => {
  const invalid: string[] = [];
  if (!html) return invalid;

  IMG_SRC_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null = IMG_SRC_REGEX.exec(html);
  while (match !== null) {
    const src = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (!isAllowedEmailImageSrc(src)) {
      invalid.push(src || '(src vacío)');
    }
    match = IMG_SRC_REGEX.exec(html);
  }
  return invalid;
};

export const hasScriptTag = (html: string): boolean =>
  SCRIPT_TAG_REGEX.test(html);

export const hasTemplateVariable = (
  html: string,
  variable: string,
): boolean => {
  if (!html || !variable) return false;
  const pattern = new RegExp(`\\{\\{\\s*${escapeRegExp(variable)}\\s*\\}\\}`);
  return pattern.test(html);
};

export const getMissingRequiredVariables = (
  html: string,
  requiredVariables: string[],
): string[] =>
  requiredVariables.filter(variable => !hasTemplateVariable(html, variable));

export interface DocsIntegrityCheckItem {
  key: string;
  label: string;
  ok: boolean;
}

export const checkDocsLoginIntegrity = (
  html: string,
): { valid: boolean; checks: DocsIntegrityCheckItem[] } => {
  const checks: DocsIntegrityCheckItem[] = [
    {
      key: 'form',
      label: 'Contiene etiqueta <form>',
      ok: /<form\b/i.test(html),
    },
    {
      key: 'password',
      label: 'Contiene campo type="password"',
      ok: /type\s*=\s*["']?password["']?/i.test(html),
    },
    {
      key: 'turnstile',
      label: 'Conserva marcador de Cloudflare Turnstile',
      ok:
        /TURNSTILE_SITE_KEY/.test(html) ||
        /cf-turnstile/i.test(html) ||
        /turnstile/i.test(html),
    },
  ];
  return {
    valid: checks.every(item => item.ok),
    checks,
  };
};
