import { decryptBackup, encryptBackup, isEncrypted } from './backup-crypto';

/** Made by the desktop app's electron/sync/crypto.ts: both apps must read each other's files. */
const FROM_DESKTOP = '{"format":"winnotes-backup-enc","version":1,"kdf":"scrypt","N":32768,"r":8,"p":1,"salt":"zX/oFdpu7JSkTyv38RmF3A==","iv":"0MGAaNjwhzjJmzDO","tag":"S9hT6jZm3kBYsezMCgHbiQ==","data":"0hAa2pjaFFkoyEc2QtnJN5cr3H1kl/+KiYRnXEhD7ssGN6XvhttGpCZT"}';

describe('backup-crypto (Android)', () => {
  it('opens a backup encrypted on the desktop', async () => {
    expect(isEncrypted(FROM_DESKTOP)).toBeTrue();
    expect(await decryptBackup(FROM_DESKTOP, 'pässphrase 1')).toBe('{"hello":"wörld ✓"}');
  });

  it('round-trips and never contains the plain text', async () => {
    const enc = await encryptBackup('{"secret":"note"}', 'long enough');
    expect(isEncrypted(enc)).toBeTrue();
    expect(enc).not.toContain('note"');
    expect(await decryptBackup(enc, 'long enough')).toBe('{"secret":"note"}');
  });

  it('rejects a wrong passphrase', async () => {
    await expectAsync(decryptBackup(FROM_DESKTOP, 'wrong one')).toBeRejectedWithError(/passphrase/i);
  });
});
