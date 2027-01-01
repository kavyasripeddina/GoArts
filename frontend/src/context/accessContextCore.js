import { createContext, useContext } from 'react';

export const AccessContext = createContext(null);

/**
 * `allowed` is true once the account has an approved ID. `requireAccess('save artists')` returns true when it is,
 * and otherwise opens the sign-in or ID prompt and returns false. Pass `from` to come back to another address.
 */
export const useAccess = () => useContext(AccessContext);
