import { expect } from '@playwright/test';
import type { InvokeArgs } from '@tauri-apps/api/core';
import { test } from './utils/fixtures';

test('it applies a valid trim to the card download', async ({ page }) => {
  const downloads: { groupId: string; items: { id: string }[] }[] = [];
  await page.exposeFunction('recordTrimDownload', (args: (typeof downloads)[number]) => downloads.push(args));
  await page.goto('/');
  await page.getByPlaceholder('Enter a video/playlist link to add to the queue').fill('https://youtu.be/trim-test?t=30');
  await page.getByRole('button', { name: 'Add', exact: true }).click();

  await page.evaluate(() => {
    const tauri = window.__TAURI_INTERNALS__;
    const invoke = tauri.invoke;
    const { recordTrimDownload } = window as Window & { recordTrimDownload?: (args: InvokeArgs) => Promise<void> };
    tauri.invoke = async (command, args) => {
      if (command === 'media_download' && args) await recordTrimDownload?.(args);
      return invoke(command, args);
    };
  });

  const card = page.locator('article.card');
  const trim = card.getByRole('button', { name: 'Trim video' });
  const dialog = page.getByRole('dialog', { name: 'Trim video' });
  const start = dialog.getByLabel('Start at');
  const end = dialog.getByLabel('Stop at');
  const apply = dialog.getByRole('button', { name: 'Apply and download' });
  const startFromLink = dialog.getByRole('button', { name: 'Start at 00:00:30 from link' });
  const endFromLink = dialog.getByRole('button', { name: 'Stop at 00:00:30 from link' });

  await expect(card.getByText('Duration: 02:00')).toBeVisible();
  await trim.click();
  await expect(start).toHaveValue('00:00:00');
  await expect(end).toHaveValue('00:02:00');
  await expect(apply).toBeDisabled();
  await startFromLink.click();
  await expect(start).toHaveValue('00:00:30');
  await expect(endFromLink).toBeDisabled();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(card.getByText('Trimmed', { exact: true })).toHaveCount(0);
  expect(downloads).toHaveLength(0);

  await trim.click();
  await expect(start).toHaveValue('00:00:00');
  await endFromLink.click();
  await expect(end).toHaveValue('00:00:30');
  await expect(startFromLink).toBeDisabled();
  await start.fill('30');
  await expect(apply).toBeDisabled();
  await end.fill('121');
  await expect(apply).toBeDisabled();
  await expect(dialog.getByText('The timestamp cannot exceed the video duration.')).toBeVisible();
  await end.fill('29');
  await expect(apply).toBeDisabled();
  await end.fill('0:45');
  const includeTimestamps = dialog.getByRole('checkbox', { name: 'Include timestamps in filename' });
  await expect(includeTimestamps).toBeChecked();
  await apply.click();

  await expect(dialog).toBeHidden();
  await expect(trim).toBeDisabled();
  await expect(card.getByText('Downloading clip…')).toBeVisible();
  await expect(card.getByText('Duration: 00:15')).toContainText('Trimmed');
  await expect.poll(() => downloads).toMatchObject([{
    items: [{
      url: 'https://www.youtube.com/watch?v=trim-test',
      overrides: { output: {
        partialDownload: { section: { start: '00:00:30', end: '00:00:45' } },
        fileNameTemplate: expect.stringMatching(/-00-30-00-45\.%\(ext\)s$/),
      } },
    }],
  }]);

  const [{ groupId, items: [{ id }] }] = downloads;
  await page.evaluate(async ({ id, groupId }) => {
    const invoke = window.__TAURI_INTERNALS__.invoke;
    await invoke('plugin:event|emit', {
      event: 'media_progress_stage',
      payload: { id, groupId, stage: 'downloading' },
    });
    await invoke('plugin:event|emit', {
      event: 'media_progress',
      payload: { id, groupId, category: 'video', percentage: 25 },
    });
  }, { id, groupId });
  await expect(card.getByRole('progressbar')).toHaveAttribute('value', '25');

  await page.evaluate(async (payload) => {
    await window.__TAURI_INTERNALS__.invoke('plugin:event|emit', { event: 'media_complete', payload });
  }, { id, groupId });
  await expect(card.getByRole('progressbar')).toHaveAttribute('value', '100');
  await expect(card.getByText('Duration: 00:15')).toContainText('Trimmed');
});
