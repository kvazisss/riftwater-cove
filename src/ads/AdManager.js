/**
 * Unified Pikabu Games / HTML5 Ad & Timed Boost Manager
 * - Interstitial ad cadence: ~240 seconds (4 minutes) on natural transitions
 * - Rewarded ads: timed Lucky Boost (3 min), Market x2 sale, Auto-Rod Crate x2 sale
 * - Integrates seamlessly with host SDKs (PikabuGamesSDK / ysdk / parent postMessage)
 *   and provides a clean standalone preview modal when hosted on GitHub Pages.
 */

export const INTERSTITIAL_COOLDOWN_MS = 240_000;
export const BOOST_DURATION_MS = 180_000;
const DONATE_PACK_PRODUCT_ID = 'imperial_leviathan_pack_100rub';

export class AdManager {
  constructor(options = {}) {
    this.nowFn = typeof options.nowFn === 'function' ? options.nowFn : () => Date.now();
    this.interstitialCooldownMs =
      Number(options.interstitialCooldownMs) > 0
        ? Number(options.interstitialCooldownMs)
        : INTERSTITIAL_COOLDOWN_MS;
    this.boostDurationMs =
      Number(options.boostDurationMs) > 0 ? Number(options.boostDurationMs) : BOOST_DURATION_MS;

    // Wait 240s from session start before first interstitial break
    this.lastInterstitialAt =
      typeof options.initialLastInterstitialAt === 'number'
        ? options.initialLastInterstitialAt
        : this.nowFn();
    this.boostExpiresAt = Math.max(0, Number(options.initialBoostExpiresAt) || 0);
    this.isAdActive = false;
    this.gameReadySent = false;

    this.interstitialsShown = 0;
    this.rewardedShown = 0;
    this.onAdStateChange = typeof options.onAdStateChange === 'function' ? options.onAdStateChange : null;
    this.overlayRenderer = typeof options.overlayRenderer === 'function' ? options.overlayRenderer : null;
    this._sdk = null;
    this._activeTimer = null;
  }

  async initPlatformSdk(timeoutMs = 1500) {
    if (typeof window === 'undefined') return null;
    if (this._sdk || typeof window.PkbSDK?.init !== 'function') return this.getGlobalSdk();
    this._sdkInitPromise ??= this.initPikabuSdk();

    // Let the game load even if the host is slow. Keep the SDK once it arrives.
    let timer;
    try {
      return await Promise.race([
        this._sdkInitPromise,
        new Promise((resolve) => { timer = setTimeout(() => resolve(null), timeoutMs); }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  async initPikabuSdk() {
    try {
      const sdk = await window.PkbSDK.init();
      if (sdk) {
        this._sdk = sdk;
        if (this.gameReadySent) sdk.gameStarted?.();
        return sdk;
      }
    } catch {
      // The SDK may be unavailable outside the platform.
    }
    return this.getGlobalSdk();
  }

  getGlobalSdk() {
    if (this._sdk) return this._sdk;
    if (typeof window === 'undefined') return null;
    const candidate =
      (window.PkbSDK && typeof window.PkbSDK.init !== 'function' ? window.PkbSDK : null) ||
      window.PikabuGamesSDK ||
      window.pikabuGames ||
      window.PGSDK ||
      window.ysdk ||
      null;
    if (candidate) {
      this._sdk = candidate;
      return candidate;
    }
    return null;
  }

  getPlatformPlayer() {
    const sdk = this.getGlobalSdk();
    const p = sdk?.player;
    if (!p) return null;
    return {
      id: p.id || null,
      name: typeof p.name === 'string' ? p.name : '',
      isAuthorized: Boolean(p.isAuthorized),
    };
  }

  async getSignedLeaderboardPlayer(playerId) {
    const sdk = this.getGlobalSdk();
    if (!playerId || sdk?.player?.id !== playerId || !sdk.player.isAuthorized ||
        typeof sdk.player.getSignedData !== 'function') return null;
    const signedData = await sdk.player.getSignedData();
    return sdk.player.id === playerId && sdk.player.isAuthorized ? signedData : null;
  }

  async saveCloudData(key, jsonStr) {
    const sdk = this.getGlobalSdk();
    if (!sdk) return false;
    try {
      if (typeof sdk.storage?.setItem === 'function') {
        await sdk.storage.setItem(key, jsonStr);
        return true;
      }
      if (typeof sdk.storage?.getAll === 'function' && typeof sdk.storage?.set === 'function') {
        await sdk.storage.set(key, jsonStr);
        return true;
      }
      if (typeof sdk.storage?.set === 'function') {
        await sdk.storage.set({ [key]: jsonStr });
        return true;
      }
      if (typeof sdk.player?.setData === 'function') {
        await sdk.player.setData({ [key]: jsonStr }, true);
        return true;
      }
    } catch {
      // Cloud save fallback stays local without crashing
    }
    return false;
  }

  async loadCloudData(key) {
    const sdk = this.getGlobalSdk();
    if (!sdk) return null;
    try {
      if (typeof sdk.storage?.getItem === 'function') {
        const val = await sdk.storage.getItem(key);
        return typeof val === 'string' ? val : null;
      }
      if (typeof sdk.storage?.getAll === 'function' && typeof sdk.storage?.get === 'function') {
        const val = await sdk.storage.get(key);
        return typeof val === 'string' ? val : null;
      }
      if (typeof sdk.storage?.get === 'function') {
        const res = await sdk.storage.get([key]);
        const val = res && typeof res === 'object' ? res[key] : null;
        return typeof val === 'string' ? val : null;
      }
      if (typeof sdk.player?.getData === 'function') {
        const res = await sdk.player.getData([key]);
        const val = res && typeof res === 'object' ? res[key] : null;
        return typeof val === 'string' ? val : null;
      }
    } catch {
      return null;
    }
    return null;
  }

  notifyGameReady() {
    if (this.gameReadySent) return;
    this.gameReadySent = true;
    const sdk = this.getGlobalSdk();
    try {
      sdk?.gameStarted?.();
      sdk?.features?.LoadingAPI?.ready?.();
      sdk?.gameReady?.();
      sdk?.ready?.();
      if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'PIKABU_GAME_READY', game: 'riftwater-cove' }, '*');
      }
    } catch {
      // ignore host bridge errors in standalone environments
    }
  }

  notifyGameplayStart() {
    const sdk = this.getGlobalSdk();
    try {
      sdk?.features?.GameplayAPI?.start?.();
    } catch {
      // ignore
    }
  }

  notifyGameplayStop() {
    const sdk = this.getGlobalSdk();
    try {
      sdk?.features?.GameplayAPI?.stop?.();
    } catch {
      // ignore
    }
  }

  setBoostExpiresAt(ts) {
    this.boostExpiresAt = Math.max(0, Number(ts) || 0);
  }

  isLuckBoostActive() {
    return this.nowFn() < this.boostExpiresAt;
  }

  getLuckBoostRemainingSec() {
    const remMs = Math.max(0, this.boostExpiresAt - this.nowFn());
    return Math.ceil(remMs / 1000);
  }

  activateLuckBoost(durationMs = this.boostDurationMs) {
    const now = this.nowFn();
    const base = this.boostExpiresAt > now ? this.boostExpiresAt : now;
    this.boostExpiresAt = base + durationMs;
    return this.boostExpiresAt;
  }

  getInterstitialCooldownRemainingSec() {
    const elapsed = Math.max(0, this.nowFn() - this.lastInterstitialAt);
    return Math.max(0, Math.ceil((this.interstitialCooldownMs - elapsed) / 1000));
  }

  canShowInterstitial(isBusy = false) {
    if (this.isAdActive || isBusy) return false;
    return this.nowFn() - this.lastInterstitialAt >= this.interstitialCooldownMs;
  }

  async _invokeHostInterstitial() {
    const sdk = this.getGlobalSdk();
    if (!sdk) return null;

    // Official Pikabu Games PkbSDK fullscreen ad
    if (sdk.ads?.fullscreen?.show) {
      try {
        if (sdk.ads.fullscreen.isSupported === false) return false;
        if (typeof sdk.ads.fullscreen.canShow === 'function') {
          const can = await sdk.ads.fullscreen.canShow();
          if (!can) return false;
        }
        const res = await sdk.ads.fullscreen.show();
        return res === undefined ? true : Boolean(res?.rendered ?? res?.shown ?? res !== false);
      } catch {
        return false;
      }
    }

    if (sdk.adv?.showFullscreenAdv) {
      return new Promise((resolve) => {
        try {
          sdk.adv.showFullscreenAdv({
            callbacks: {
              onClose: (wasShown) => resolve(Boolean(wasShown)),
              onError: () => resolve(false),
            },
          });
        } catch {
          resolve(false);
        }
      });
    }

    if (typeof sdk.showInterstitial === 'function') {
      try {
        const res = await sdk.showInterstitial();
        return res !== false;
      } catch {
        return false;
      }
    }
    return null;
  }

  async _invokeHostRewarded(placement) {
    const sdk = this.getGlobalSdk();
    if (!sdk) return null;

    // Official Pikabu Games PkbSDK rewarded ad
    if (sdk.ads?.rewarded?.show) {
      try {
        if (sdk.ads.rewarded.isSupported === false) return false;
        if (typeof sdk.ads.rewarded.canShow === 'function') {
          const can = await sdk.ads.rewarded.canShow();
          if (!can) return false;
        }
        const res = await sdk.ads.rewarded.show();
        return res?.reward === true;
      } catch {
        return false;
      }
    }

    if (sdk.adv?.showRewardedVideo) {
      return new Promise((resolve) => {
        let rewarded = false;
        try {
          sdk.adv.showRewardedVideo({
            callbacks: {
              onRewarded: () => {
                rewarded = true;
              },
              onClose: () => resolve(rewarded),
              onError: () => resolve(false),
            },
          });
        } catch {
          resolve(false);
        }
      });
    }

    if (typeof sdk.showRewarded === 'function') {
      try {
        const res = await sdk.showRewarded(placement);
        return Boolean(res);
      } catch {
        return false;
      }
    }
    return null;
  }

  async tryShowInterstitial(reason = 'transition', opts = {}) {
    if (!this.canShowInterstitial(Boolean(opts.isBusy))) {
      return { shown: false, reason: 'cooldown' };
    }

    this.isAdActive = true;
    this.notifyGameplayStop();
    this.onAdStateChange?.({ active: true, kind: 'interstitial', reason });

    let shown = false;
    try {
      const hostRes = await this._invokeHostInterstitial();
      if (hostRes !== null) {
        shown = hostRes;
      } else if (this.overlayRenderer) {
        const ok = await this.overlayRenderer({
          kind: 'interstitial',
          reason,
          durationSec: opts.durationSec ?? 3,
        });
        shown = Boolean(ok);
      }
      if (shown) {
        this.lastInterstitialAt = this.nowFn();
        this.interstitialsShown += 1;
      }
    } finally {
      this.isAdActive = false;
      this.notifyGameplayStart();
      this.onAdStateChange?.({ active: false, kind: 'interstitial', reason, shown });
    }
    return { shown, reason };
  }

  async showRewarded(placement = 'boost', opts = {}) {
    if (this.isAdActive) return { rewarded: false, reason: 'busy' };

    this.isAdActive = true;
    this.notifyGameplayStop();
    this.onAdStateChange?.({ active: true, kind: 'rewarded', placement });

    let rewarded = false;
    try {
      const hostRes = await this._invokeHostRewarded(placement);
      if (hostRes !== null) {
        rewarded = hostRes;
      } else if (this.overlayRenderer) {
        const ok = await this.overlayRenderer({
          kind: 'rewarded',
          placement,
          durationSec: opts.durationSec ?? 5,
          rewardLabel: opts.rewardLabel || '',
        });
        rewarded = Boolean(ok);
      }
      if (rewarded) {
        this.rewardedShown += 1;
        // Grace period after a voluntary rewarded ad so an interstitial doesn't immediately follow
        this.lastInterstitialAt = this.nowFn();
      }
    } finally {
      this.isAdActive = false;
      this.notifyGameplayStart();
      this.onAdStateChange?.({ active: false, kind: 'rewarded', placement, rewarded });
    }
    return { rewarded, placement };
  }

  async hasDonatePackPurchase() {
    const sdk = this.getGlobalSdk();
    const playerId = sdk?.player?.id;
    if (!playerId || !sdk.player.isAuthorized || typeof sdk.store?.getPurchases !== 'function') {
      return false;
    }

    try {
      const purchases = await sdk.store.getPurchases();
      return sdk.player?.id === playerId && sdk.player.isAuthorized === true &&
        Array.isArray(purchases) && purchases.some((purchase) => purchase?.productId === DONATE_PACK_PRODUCT_ID);
    } catch {
      return false;
    }
  }

  async getDonatePackPrice() {
    const sdk = this.getGlobalSdk() ?? await this.initPlatformSdk();
    if (typeof sdk?.store?.getProducts !== 'function') return null;

    try {
      const products = await sdk.store.getProducts();
      const product = products.find((entry) => entry?.id === DONATE_PACK_PRODUCT_ID);
      // The live Pikabu catalog can omit the currency for ruble prices.
      return (product?.currencyCode ?? 'RUB') === 'RUB' && Number.isSafeInteger(product?.price) && product.price > 0
        ? product.price
        : null;
    } catch {
      return null;
    }
  }

  async purchaseDonatePack(productId = DONATE_PACK_PRODUCT_ID) {
    if (this.isAdActive) return { purchased: false, reason: 'IN_PROGRESS' };
    this.isAdActive = true;
    try {
      const sdk = this.getGlobalSdk() ?? await this.initPlatformSdk();
      if (typeof sdk?.store?.purchase !== 'function') {
        return { purchased: false, reason: 'UNAVAILABLE' };
      }

      this.onAdStateChange?.({ active: true, kind: 'payment', placement: productId });
      try {
        const result = await sdk.store.purchase({ productId });
        if (result?.success === true && result.purchase?.productId === productId) {
          return { purchased: true };
        }
        return { purchased: false, reason: result?.reason ?? 'UNKNOWN' };
      } finally {
        this.onAdStateChange?.({ active: false, kind: 'payment', placement: productId });
      }
    } catch {
      return { purchased: false, reason: 'UNKNOWN' };
    } finally {
      this.isAdActive = false;
    }
  }
}
