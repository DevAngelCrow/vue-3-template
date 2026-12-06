import { describe, expect, it } from 'vitest';

import {
  checkDocsLoginIntegrity,
  findInvalidEmailImageSources,
  getMissingRequiredVariables,
  hasScriptTag,
  isAllowedEmailImageSrc,
  isPublicHttpsUrl,
} from '@/modules/admin/utils/templateValidation';

describe('templateValidation', () => {
  describe('isPublicHttpsUrl / isAllowedEmailImageSrc', () => {
    it('acepta URLs públicas https://', () => {
      expect(isPublicHttpsUrl('https://cdn.example.com/logo.png')).toBe(true);
      expect(
        isAllowedEmailImageSrc('https://assets.myapp.io/email/header.jpg'),
      ).toBe(true);
    });

    it('acepta placeholders {{VARIABLE}} en src de imágenes de correo', () => {
      expect(isAllowedEmailImageSrc('{{BRAND_LOGO_URL}}')).toBe(true);
      expect(isAllowedEmailImageSrc('{{ LOGO_URL }}')).toBe(true);
    });

    it('rechaza http://, data:, localhost y rutas relativas', () => {
      expect(isPublicHttpsUrl('http://cdn.example.com/logo.png')).toBe(false);
      expect(isPublicHttpsUrl('https://localhost:3000/logo.png')).toBe(false);
      expect(isPublicHttpsUrl('https://127.0.0.1/logo.png')).toBe(false);
      expect(isPublicHttpsUrl('/uploads/logo.png')).toBe(false);
      expect(isAllowedEmailImageSrc('data:image/png;base64,AAA')).toBe(false);
      expect(isAllowedEmailImageSrc('http://example.com/a.png')).toBe(false);
      expect(isAllowedEmailImageSrc('')).toBe(false);
    });
  });

  describe('findInvalidEmailImageSources', () => {
    it('detecta únicamente etiquetas <img> con src no HTTPS', () => {
      const html = `
        <div>
          <img src="https://cdn.example.com/ok.png" alt="ok" />
          <img src="{{BRAND_LOGO_URL}}" alt="var" />
          <img src="http://insecure.example.com/bad.png" alt="http" />
          <img src="/api/v1/storage/storage-files/123" alt="rel" />
          <img src="data:image/png;base64,1234" alt="data" />
        </div>
      `;
      expect(findInvalidEmailImageSources(html)).toEqual([
        'http://insecure.example.com/bad.png',
        '/api/v1/storage/storage-files/123',
        'data:image/png;base64,1234',
      ]);
    });
  });

  describe('getMissingRequiredVariables y hasScriptTag', () => {
    it('detecta variables requeridas faltantes tolerando espacios', () => {
      const html = '<p>Hola {{ USER_NAME }}, confirma tu cuenta.</p>';
      expect(
        getMissingRequiredVariables(html, ['USER_NAME', 'VERIFICATION_URL']),
      ).toEqual(['VERIFICATION_URL']);
    });

    it('detecta etiquetas <script>', () => {
      expect(hasScriptTag('<p>Hola</p><script>alert(1)</script>')).toBe(true);
      expect(hasScriptTag('<p>Hola</p>')).toBe(false);
    });
  });

  describe('checkDocsLoginIntegrity', () => {
    it('valida marcadores mínimos para DOCS_LOGIN', () => {
      const validHtml = `
        <form id="loginForm">
          <input type="password" name="password" />
          <div class="cf-turnstile" data-sitekey="{{TURNSTILE_SITE_KEY}}"></div>
        </form>
      `;
      expect(checkDocsLoginIntegrity(validHtml).valid).toBe(true);

      const brokenHtml = '<div>Sin formulario</div>';
      const result = checkDocsLoginIntegrity(brokenHtml);
      expect(result.valid).toBe(false);
      expect(result.checks.every(item => !item.ok)).toBe(true);
    });
  });
});
