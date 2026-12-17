/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

class VoiceRegistry {
  #active = null;

  claim(owner, onRevoked) {
    if (this.#active && this.#active.owner !== owner) {
      const previous = this.#active;
      this.#active = null;
      try {
        previous.onRevoked?.();
      } catch {}
    }
    const entry = { owner, onRevoked };
    this.#active = entry;
    return () => {
      if (this.#active === entry) {
        this.#active = null;
      }
    };
  }

  release(owner) {
    if (this.#active?.owner === owner) {
      this.#active = null;
    }
  }
}

export const voiceRegistry = new VoiceRegistry();
