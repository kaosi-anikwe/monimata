/** Invites to a plan, as links to the website that open here. */

const INVITE =
  /^https:\/\/(?:www\.)?monimata\.ng\/join\/?\?(?:[^#]*&)?code=([\w-]+)/;

/**
 * Where the app shows an invite's link, or null for any other link:
 * `https://monimata.ng/join?code=…`.
 */
export function inviteRouteOf(link: string): string | null {
  const code = INVITE.exec(link)?.[1];
  return code ? `/join?code=${code}` : null;
}
