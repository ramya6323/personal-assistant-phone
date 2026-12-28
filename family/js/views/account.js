// Signing in and out, and the screens around it.

import * as cloud from "../cloud.js";
import * as store from "../store.js";
import { closeSheet, field, html, openSheet, toast } from "../ui.js";

const STATUS = {
  idle: "Everything is saved to your login.",
  saving: "Saving your latest changes.",
  offline: "No connection right now. Changes are kept on this phone and sent when you're back online.",
  signin: "Your sign-in ran out. Sign in again to keep saving online. Nothing on this phone is lost.",
  waiting: "This account has no data yet.",
  error: "Couldn't sync just now. Your changes are safe on this phone and I'll keep trying.",
};

const signInForm = () => html`<form data-form="sign-in">
  ${field("Email", html`<input name="email" type="email" autocomplete="username" autocapitalize="off" required value="${cloud.user()?.email || ""}">`)}
  ${field("Password", html`<input name="password" type="password" autocomplete="current-password" required>`)}
  <p class="problem" role="alert"></p><button class="btn main">Sign in</button></form>`;

function openLogin() {
  openSheet("Sign in", html`${store.isLocal() && html`<p>A login keeps a private online copy of what's on this phone, so you can get it back on a new phone. Whoever runs the family's account could look it up in the database.</p>`}${signInForm()}`);
}

export function accountCard() {
  if (store.isLocal()) {
    return html`<section class="account"><div class="head"><h2>Only on this phone</h2></div>
      <p>Everything you enter stays on this phone. Nobody else can see it, and there is no online copy, so save a backup file now and then.</p>
      ${cloud.configured() && html`<button class="btn" data-act="account">I was given a login</button>`}
      <button class="btn quiet" data-act="start-over">Start over</button></section>`;
  }
  if (store.isSample()) {
    return html`<section class="account"><div class="head"><h2>You're looking at sample data</h2></div>
      <p>The names and numbers are made up. Set it up when you're ready to use your own.</p>
      <button class="btn main" data-act="set-up">Set up my own</button>
      ${cloud.configured() && html`<button class="btn" data-act="login">I was given a login</button>`}</section>`;
  }
  return html`<section class="account"><div class="head"><h2>Your login</h2></div>
    <p>Signed in as ${cloud.user()?.email || "nobody"}. ${STATUS[store.syncStatus()]}</p>
    ${store.syncStatus() === "signin" ? html`<button class="btn main" data-act="account">Sign in again</button>` : html`<button class="btn" data-act="retry">Sync now</button>`}
    <button class="btn quiet" data-act="sign-out">Sign out</button></section>`;
}

/** Shown when signed in, before any data has arrived. */
export const waiting = () => html`<section class="account"><h2>${store.syncStatus() === "waiting" ? "Almost there" : "Getting your data"}</h2>
  <p>${{ waiting: "This login has no data yet.",
    offline: "I can't reach the internet. Check your connection, then try again.", signin: "Please sign in again.",
    error: "Something went wrong while fetching your data. Please try again." }[store.syncStatus()] || "This takes a few seconds."}</p>
  <button class="btn main" data-act="${store.syncStatus() === "signin" ? "account" : "retry"}">${store.syncStatus() === "signin" ? "Sign in" : "Check again"}</button>
  <button class="btn quiet" data-act="sign-out">Sign out</button></section>`;

export const actions = {
  account: () => {
    if (store.isSample() && !cloud.configured()) { location.hash = "settings"; return; }
    if (store.isSample()) openSheet("Sample data", accountCard());
    else if (store.isLocal() || store.syncStatus() === "signin") openLogin();
    else openSheet("Your login", accountCard());
  },
  login: openLogin,
  "start-over": (sure) => {
    if (sure === "yes") { closeSheet(); store.startOver(); location.hash = "today"; return; }
    openSheet("Erase everything?", html`<p>This deletes your schedule, appointments and money details from this phone. Only a backup file can bring them back.</p>
      <button class="btn main" data-act="close">Keep my data</button><button class="btn quiet" data-act="start-over" data-arg="yes">Erase and start over</button>`);
  },
  "sign-out": async (sure) => {
    const n = store.pendingCount();
    if (n && sure !== "yes") {
      openSheet("Sign out?", html`<p>${n} ${n === 1 ? "change hasn't" : "changes haven't"} been sent yet and would be lost.</p>
        <button class="btn main" data-act="close">Stay signed in</button><button class="btn quiet" data-act="sign-out" data-arg="yes">Sign out anyway</button>`);
      return;
    }
    closeSheet();
    await store.signOut();
    toast("Signed out. Your data was removed from this phone.");
  },
};
export const forms = {
  "sign-in": async ({ email, password }) => {
    try { await store.signIn(email.trim(), password); } catch (e) { return e.message; }
    closeSheet();
  },
};
