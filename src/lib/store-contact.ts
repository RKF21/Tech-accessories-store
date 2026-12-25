/** Contact details come from the environment so they never need a code change. */
export function getStoreContact(env: Record<string, string | undefined> = process.env) {
  return {
    email: env.STORE_CONTACT_EMAIL?.trim() || null,
    phone: env.STORE_PHONE?.trim() || null,
    address: env.STORE_ADDRESS?.trim() || null,
  };
}
