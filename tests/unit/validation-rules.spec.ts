import { describe, expect, it } from 'vitest';

import {
  emailFormat,
  noEmojis,
  passwordValidation,
  requiredNumber,
  requiredText,
} from '@/core/utils/validationRules';

describe('validationRules', () => {
  it('enforces NestJS password complexity (upper, lower, digit, special, 8..150, no emojis)', async () => {
    const schema = passwordValidation();

    await expect(schema.validate('Abcd123!')).resolves.toBe('Abcd123!');
    await expect(schema.validate('abcdef12')).rejects.toThrow();
    await expect(schema.validate('ABCDEF12!')).rejects.toThrow();
    await expect(schema.validate('Abcdefgh!')).rejects.toThrow();
    await expect(schema.validate('Abcdef12')).rejects.toThrow();
    await expect(schema.validate('Ab1!')).rejects.toThrow();
    await expect(schema.validate('Ab1!' + 'a'.repeat(147))).rejects.toThrow();
    await expect(schema.validate('Abcd123!😀')).rejects.toThrow();
  });

  it('validates emailFormat required and optional modes', async () => {
    const requiredEmail = emailFormat(undefined, true);
    const optionalEmail = emailFormat(undefined, false);

    await expect(requiredEmail.validate('user@example.com')).resolves.toBe(
      'user@example.com',
    );
    await expect(requiredEmail.validate('')).rejects.toThrow();
    await expect(requiredEmail.validate('bad-email')).rejects.toThrow();
    await expect(optionalEmail.validate(undefined)).resolves.toBeUndefined();
    await expect(optionalEmail.validate('bad-email')).rejects.toThrow();
  });

  it('rejects emojis with noEmojis rule', async () => {
    const schema = noEmojis();
    await expect(schema.validate('Texto válido 123!')).resolves.toBe(
      'Texto válido 123!',
    );
    await expect(schema.validate('Hola 🚀')).rejects.toThrow();
  });

  it('validates requiredText and requiredNumber bounds', async () => {
    await expect(requiredText().validate('ok')).resolves.toBe('ok');
    await expect(requiredText().validate('')).rejects.toThrow();

    const numSchema = requiredNumber('Req', 'Invalid', 2, 10);
    await expect(numSchema.validate(5)).resolves.toBe(5);
    await expect(numSchema.validate(1)).rejects.toThrow();
    await expect(numSchema.validate(11)).rejects.toThrow();
    await expect(numSchema.validate('abc')).rejects.toThrow();
  });
});
