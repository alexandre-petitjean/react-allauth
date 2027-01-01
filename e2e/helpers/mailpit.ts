const MAILPIT_URL = 'http://localhost:8025'

interface MailpitMessageSummary {
  ID: string
  To: { Address: string }[]
}

/** Count the Mailpit messages sent to `email`. */
export async function messageCountFor(email: string): Promise<number> {
  const search = await fetch(
    `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
  )
  const { messages } = (await search.json()) as {
    messages: MailpitMessageSummary[]
  }
  return messages.length
}

/**
 * Return what `pattern` captures in the most recent Mailpit message sent to
 * `email`. Polls because delivery is asynchronous relative to the API call.
 */
async function latestMatchFor(email: string, pattern: RegExp): Promise<string> {
  let lastBody = ''
  for (let attempt = 0; attempt < 20; attempt++) {
    const search = await fetch(
      `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
    )
    const { messages } = (await search.json()) as {
      messages: MailpitMessageSummary[]
    }
    if (messages.length > 0) {
      const detail = await fetch(
        `${MAILPIT_URL}/api/v1/message/${messages[0]!.ID}`,
      )
      lastBody = ((await detail.json()) as { Text: string }).Text
      const match = lastBody.match(pattern)
      if (match) return match[1]!
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`No match for ${pattern} in mail to ${email}:\n${lastBody}`)
}

/** The code sits alone on its own line, e.g. "NDKM-PNCR". */
export function latestCodeFor(email: string): Promise<string> {
  return latestMatchFor(
    email,
    /^\s*([A-Z0-9]{4,8}(?:-[A-Z0-9]{4,8})?)\s*$/m,
  )
}

/** The link of a password reset email. */
export function latestResetLinkFor(email: string): Promise<string> {
  return latestMatchFor(email, /(https?:\/\/\S+\/password\/reset\/key\/\S+)/)
}
