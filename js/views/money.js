// The Money page: spending, bills, pay and credit cards.

import { html, parts } from "../ui.js";
import { bills, pay, spending } from "./budget.js";
import * as debt from "./debt.js";

export const title = () => "Money";
export const PARTS = [["spending", "Spending"], ["bills", "Bills"], ["pay", "Pay"], ["cards", "Cards"]];
export const render = (part) => html`${parts("money", PARTS, part)}${{ spending, bills, pay, cards: debt.render }[part]()}`;
export const after = () => debt.after();
