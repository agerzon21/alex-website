import { linkTo, wanted, type Want } from '../shared/rates';

/** What Alex chose in the price list while a client's call was open. It stays on this device until it is in a proposal. */
const KEY = (person: number) => `gerz.want.${person}`;
export const chosenFor = (person: number): Want | null => { try { const l = localStorage.getItem(KEY(person)); return l ? wanted(l.split('/').slice(1)) : null; } catch { return null; } };
export const choose = (person: number, w: Want) => { try { localStorage.setItem(KEY(person), linkTo(w)); } catch { /* private mode */ } };
export const forgetChoice = (person: number) => { try { localStorage.removeItem(KEY(person)); } catch { /* private mode */ } };
