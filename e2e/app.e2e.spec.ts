import { expect, test } from '@playwright/test';

const SEED_ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || 'admin@eventhub.local';
const SEED_ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'DemoPass123!';

test.describe('Event Ticket Booking System E2E (PostgreSQL + Express + React)', () => {
  test('registers user, enforces protected routing, syncs booking/cancellation seats, and supports mobile layout', async ({ page }) => {
    const suffix = Date.now();
    const userEmail = `e2e-user-${suffix}@example.com`;

    await page.goto('/events');
    await expect(page).toHaveURL(/\/login$/);

    await page.getByRole('link', { name: /create account|register/i }).first().click();
    await page.getByLabel('Full Name').fill('E2E Attendee');
    await page.getByLabel('Email').fill(userEmail);
    await page.getByLabel('Password').fill('E2EPassword123!');
    await page.getByRole('button', { name: /create account/i }).click();

    await expect(page).toHaveURL(/\/events$/);
    const jazzCard = page.locator('article', { hasText: 'Midnight Blue Jazz Night' });
    await expect(jazzCard).toBeVisible();
    const initialSeatText = await jazzCard.getByText(/\d+ seats left/).innerText();
    const initialSeats = Number(initialSeatText.match(/(\d+)/)?.[1] ?? 0);
    expect(initialSeats).toBeGreaterThanOrEqual(2);

    await jazzCard.getByLabel('Tickets').fill('2');
    await jazzCard.getByRole('button', { name: /book midnight blue jazz night/i }).click();

    await expect(page.getByText(/booking confirmed/i)).toBeVisible();
    await expect(jazzCard.getByText(`${initialSeats - 2} seats left`)).toBeVisible();

    await page.getByRole('link', { name: 'My Bookings', exact: true }).click();
    await expect(page).toHaveURL(/\/bookings$/);
    await page.reload();
    await expect(page.getByText('Midnight Blue Jazz Night')).toBeVisible();
    await expect(page.getByText('CONFIRMED', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: /cancel booking/i }).first().click();
    await expect(page.getByText('CANCELLED', { exact: true })).toBeVisible();

    await page.setViewportSize({ width: 375, height: 812 });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);

    await page.getByRole('link', { name: 'Events', exact: true }).click();
    await expect(jazzCard.getByText(`${initialSeats} seats left`)).toBeVisible();
  });

  test('allows admin to create an event, abort delete in modal, then confirm delete', async ({ page }) => {
    const suffix = Date.now();
    const eventCode = `E2E-${suffix}`;
    const eventName = `Playwright Live ${suffix}`;

    await page.goto('/login');
    await page.getByLabel('Email').fill(SEED_ADMIN_EMAIL);
    await page.getByLabel('Password').fill(SEED_ADMIN_PASSWORD);
    await page.getByRole('button', { name: /^sign in$/i }).click();

    await expect(page).toHaveURL(/\/events$/);
    await page.getByRole('link', { name: 'Admin' }).click();
    await expect(page).toHaveURL(/\/admin$/);

    await page.getByLabel('Event Code').fill(eventCode);
    await page.getByLabel('Event Name').fill(eventName);
    await page.getByLabel('Venue').fill('Playwright Hall');
    await page.getByLabel('Category').fill('Concert');
    await page.getByLabel('Start Date & Time').fill('2027-09-15T19:30');
    await page.getByLabel('Ticket Price ($)').fill('49.5');
    await page.getByLabel('Available Seats').fill('40');
    await page.getByRole('button', { name: /create event/i }).click();

    const row = page.locator('article', { hasText: eventName });
    await expect(row).toBeVisible();

    await row.getByRole('button', { name: new RegExp(`delete ${eventName}`, 'i') }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: /^cancel$/i }).click();
    await expect(dialog).not.toBeVisible();
    await expect(row).toBeVisible();

    await row.getByRole('button', { name: new RegExp(`delete ${eventName}`, 'i') }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: /confirm delete/i }).click();
    await expect(row).not.toBeVisible();
  });
});
