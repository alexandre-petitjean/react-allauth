import { expect, test, type Page } from '@playwright/test'
import {
  latestCodeFor,
  latestResetLinkFor,
  messageCountFor,
} from './helpers/mailpit'
import { totpCode } from './helpers/totp'

const SEEDED_EMAIL = 'user@example.com'
const SEEDED_PASSWORD = 'playground-e2e-pass'

/**
 * Emails are made of hexadecimal digits: a password of the same digits would
 * sometimes be refused as too similar to the username.
 */
function randomPassword(): string {
  return Buffer.from(crypto.randomUUID()).toString('base64url')
}

async function logIn(page: Page, email: string, password: string) {
  const form = page.locator('form', {
    has: page.getByRole('heading', { name: 'Log in', exact: true }),
  })
  await form.getByLabel('Email').fill(email)
  await form.getByLabel('Password').fill(password)
  await form.getByRole('button', { name: 'Log in' }).click()
}

async function fillSignup(page: Page, email: string, password: string) {
  const form = page.locator('form', {
    has: page.getByRole('heading', { name: 'Sign up' }),
  })
  await form.getByLabel('Email').fill(email)
  await form.getByLabel('Password').fill(password)
  await form.getByRole('button', { name: 'Sign up' }).click()
}

/**
 * Create a verified account and stay signed in. Scenarios that change the
 * password or enable 2FA use their own account, so the seeded one stays usable.
 */
async function signUp(page: Page, password: string): Promise<string> {
  const email = `e2e-${crypto.randomUUID()}@example.com`
  await page.goto('/')
  await fillSignup(page, email, password)

  const verifyForm = page.locator('form', {
    has: page.getByRole('heading', { name: 'Verify your email' }),
  })
  await verifyForm.getByLabel('Code').fill(await latestCodeFor(email))
  await verifyForm.getByRole('button', { name: 'Verify' }).click()
  await expect(page.getByText(/Signed in as/)).toBeVisible()
  return email
}

async function logOut(page: Page) {
  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(
    page.getByRole('heading', { name: 'Log in', exact: true }),
  ).toBeVisible()
}

test('logs in and out with the seeded user', async ({ page }) => {
  await page.goto('/')
  await logIn(page, SEEDED_EMAIL, SEEDED_PASSWORD)

  await expect(page.getByText(/Signed in as/)).toBeVisible()

  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(
    page.getByRole('heading', { name: 'Log in', exact: true }),
  ).toBeVisible()
})

test('shows the API error on a wrong password', async ({ page }) => {
  await page.goto('/')
  await logIn(page, SEEDED_EMAIL, 'wrong-password')

  await expect(page.locator('.form-errors').first()).toBeVisible()
  await expect(page.getByText(/Signed in as/)).not.toBeVisible()
})

test('signs up and verifies the email by code', async ({ page }) => {
  const email = `e2e-${Date.now()}@example.com`
  await page.goto('/')

  await fillSignup(page, email, 'e2e-signup-pass-123')

  const verifyForm = page.locator('form', {
    has: page.getByRole('heading', { name: 'Verify your email' }),
  })
  await expect(verifyForm).toBeVisible()

  // Resend and verify with the freshest code: two messages must arrive.
  await expect
    .poll(() => messageCountFor(email))
    .toBeGreaterThanOrEqual(1)
  await verifyForm.getByRole('button', { name: 'Resend code' }).click()
  await expect.poll(() => messageCountFor(email)).toBeGreaterThanOrEqual(2)

  const code = await latestCodeFor(email)
  await verifyForm.getByLabel('Code').fill(code)
  await verifyForm.getByRole('button', { name: 'Verify' }).click()

  await expect(page.getByText(/Signed in as/)).toBeVisible()
})

test('logs in with a one-time code', async ({ page }) => {
  await page.goto('/')

  const form = page.locator('form', {
    has: page.getByRole('heading', { name: 'Log in by code' }),
  })
  const before = await messageCountFor(SEEDED_EMAIL)
  await form.getByLabel('Email').fill(SEEDED_EMAIL)
  await form.getByRole('button', { name: 'Send code' }).click()

  await expect(form.getByLabel('Code')).toBeVisible()
  await expect
    .poll(() => messageCountFor(SEEDED_EMAIL))
    .toBeGreaterThanOrEqual(before + 1)

  const code = await latestCodeFor(SEEDED_EMAIL)
  await form.getByLabel('Code').fill(code)
  await form.getByRole('button', { name: 'Confirm code' }).click()

  await expect(page.getByText(/Signed in as/)).toBeVisible()
})

test('lists sessions and revokes another device', async ({ browser, page }) => {
  // First device signs in.
  await page.goto('/')
  await logIn(page, SEEDED_EMAIL, SEEDED_PASSWORD)
  await expect(page.getByText(/Signed in as/)).toBeVisible()

  // Second device signs in with the same account.
  const otherContext = await browser.newContext()
  const otherPage = await otherContext.newPage()
  await otherPage.goto('/')
  await logIn(otherPage, SEEDED_EMAIL, SEEDED_PASSWORD)
  await expect(otherPage.getByText(/Signed in as/)).toBeVisible()

  // The first device now sees the other session and revokes it. Counts are
  // relative: the playground database persists across runs, so old sessions
  // may still be listed.
  await page.reload()
  const items = page.locator('.sessions-list li')
  await expect.poll(() => items.count()).toBeGreaterThanOrEqual(2)
  const before = await items.count()
  await page.getByRole('button', { name: 'Revoke' }).first().click()
  await expect(items).toHaveCount(before - 1)
  await expect(page.locator('.sessions-list')).toContainText('(current)')

  await otherContext.close()
})

test('enables 2FA, then logs in with a TOTP code and a recovery code', async ({
  page,
}) => {
  // totpCode may wait for the next 30 s period, twice.
  test.setTimeout(60_000)
  const password = randomPassword()
  const email = await signUp(page, password)

  const panel = page.locator('section', {
    has: page.getByRole('heading', { name: 'Two-factor authentication' }),
  }).last()
  await panel.getByRole('button', { name: 'Set up' }).click()
  const secret = await panel.getByTestId('totp-secret').innerText()

  // Enabling 2FA is a sensitive action: allauth asks for the password first.
  await panel.getByLabel('Code').fill(await totpCode(secret))
  await panel.getByRole('button', { name: 'Activate' }).click()
  await panel.getByLabel('Password').fill(password)
  await panel.getByRole('button', { name: 'Confirm' }).click()
  await panel.getByLabel('Code').fill(await totpCode(secret))
  await panel.getByRole('button', { name: 'Activate' }).click()
  await expect(panel.getByRole('status')).toHaveText('Enabled')

  await panel.getByRole('button', { name: 'Show recovery codes' }).click()
  const recoveryCode = await panel
    .locator('.recovery-codes li')
    .first()
    .innerText()

  const challenge = page.locator('form', {
    has: page.getByRole('heading', { name: 'Two-factor authentication' }),
  })

  await logOut(page)
  await logIn(page, email, password)
  await challenge.getByLabel('Code').fill('not-a-code')
  await challenge.getByRole('button', { name: 'Authenticate' }).click()
  await expect(challenge.locator('.form-errors')).toBeVisible()
  await expect(page.getByText(/Signed in as/)).not.toBeVisible()
  await challenge.getByLabel('Code').fill(await totpCode(secret))
  await challenge.getByRole('button', { name: 'Authenticate' }).click()
  await expect(page.getByText(/Signed in as/)).toBeVisible()

  await logOut(page)
  await logIn(page, email, password)
  await challenge.getByLabel('Code').fill(recoveryCode)
  await challenge.getByRole('button', { name: 'Authenticate' }).click()
  await expect(page.getByText(/Signed in as/)).toBeVisible()
})

test('resets a forgotten password from the emailed link', async ({ page }) => {
  const oldPassword = randomPassword()
  const newPassword = randomPassword()
  const email = await signUp(page, oldPassword)
  await logOut(page)

  const forgotForm = page.locator('form', {
    has: page.getByRole('heading', { name: 'Forgot password' }),
  })
  await forgotForm.getByLabel('Email').fill(email)
  await forgotForm.getByRole('button', { name: 'Send reset link' }).click()
  await expect(forgotForm.getByRole('status')).toBeVisible()

  const link = await latestResetLinkFor(email)
  await page.goto(link)
  await page.getByLabel('New password').fill(newPassword)
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByText('Password changed.')).toBeVisible()

  // The link works only once.
  await page.goto(link)
  await page.getByLabel('New password').fill(newPassword)
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.locator('.form-errors')).toBeVisible()

  await page.goto('/')
  await logIn(page, email, oldPassword)
  await expect(page.locator('.form-errors').first()).toBeVisible()
  await logIn(page, email, newPassword)
  await expect(page.getByText(/Signed in as/)).toBeVisible()
})

test('signs up with a passkey once the email is verified', async ({ page }) => {
  // A software authenticator answers the browser's passkey prompt.
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
    },
  })
  const email = `e2e-${crypto.randomUUID()}@example.com`
  await page.goto('/')

  const form = page.locator('form', {
    has: page.getByRole('heading', { name: 'Passkey account' }),
  })
  await form.getByLabel('Email').fill(email)
  await form.getByRole('button', { name: 'Create account' }).click()

  const verifyForm = page.locator('form', {
    has: page.getByRole('heading', { name: 'Verify your email' }),
  })
  await verifyForm.getByLabel('Code').fill(await latestCodeFor(email))
  await verifyForm.getByRole('button', { name: 'Verify' }).click()

  await form.getByRole('button', { name: 'Create passkey' }).click()
  await expect(page.getByText(/Signed in as/)).toBeVisible()
})

test('signs up through a provider, confirms by code, then sets a password', async ({
  page,
}) => {
  test.setTimeout(60_000)
  const email = `e2e-${crypto.randomUUID()}@example.com`
  await page.goto('/')

  // The dummy provider stands in for Google or Keycloak. Without an email from
  // it, allauth asks the user for one before creating the account.
  await page.getByRole('button', { name: 'Continue with Dummy' }).click()
  await page.getByLabel('Account ID').fill(String(Date.now()))
  await page.getByRole('button', { name: 'Login' }).click()

  const signupForm = page.locator('form', {
    has: page.getByRole('heading', { name: 'Finish signing up with Dummy' }),
  })
  await signupForm.getByLabel('Email').fill(email)
  await signupForm.getByRole('button', { name: 'Create account' }).click()
  const verifyForm = page.locator('form', {
    has: page.getByRole('heading', { name: 'Verify your email' }),
  })
  await verifyForm.getByLabel('Code').fill(await latestCodeFor(email))
  await verifyForm.getByRole('button', { name: 'Verify' }).click()
  await expect(page.getByText(/Signed in as/)).toBeVisible()

  // This account has no password to confirm its identity with.
  const mfa = page.locator('section', {
    has: page.getByRole('heading', { name: 'Two-factor authentication' }),
  }).last()
  await mfa.getByRole('button', { name: 'Set up' }).click()
  const secret = await mfa.getByTestId('totp-secret').innerText()
  await mfa.getByLabel('Code').fill(await totpCode(secret))
  await mfa.getByRole('button', { name: 'Activate' }).click()
  const before = await messageCountFor(email)
  await mfa.getByRole('button', { name: 'Email me a code' }).click()
  await expect.poll(() => messageCountFor(email)).toBeGreaterThan(before)
  await expect(mfa.getByLabel('Password')).not.toBeVisible()
  await mfa.getByLabel('Emailed code').fill(await latestCodeFor(email))
  await mfa.getByRole('button', { name: 'Confirm' }).click()

  const password = randomPassword()
  await page.getByLabel('New password').fill(password)
  await page.getByRole('button', { name: 'Save password' }).click()
  await expect(page.getByText('Password saved.')).toBeVisible()

  await logOut(page)
  await logIn(page, email, password)
  await expect(page.getByText(/Signed in as/)).toBeVisible()
})
