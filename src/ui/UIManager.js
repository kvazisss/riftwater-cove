import * as THREE from 'three';
import {
  BIOMES,
  RARITY_TIERS,
  BAIT_TYPES,
  DRONE_MODES,
  WORKBENCH_RECIPES,
  UPGRADE_TRACKS,
  TROPHY_PLAQUES,
  getUpgradeCost,
} from '../data/gameData.js';
import { WINCH_SLOT_DEFS } from '../entities/AutoFisherSystem.js';
import { FISHING_STATES } from '../entities/PlayerController.js';
import { CatchCinemaFX } from './CatchCinemaFX.js';

export class UIManager {
  constructor(catalog, callbacks) {
    this.catalog = catalog;
    this.cb = callbacks;

    this.catchBannerTimer = 0;
    this.levelUpTimer = 0;
    this.crankAngle = 0;
    this.activeWinchSlotId = 0;
    this.projVec = new THREE.Vector3();
    this.cinemaFX = new CatchCinemaFX();

    this.cacheDOM();
    this.bindEvents();
    this.syncStaticSheetIcons();
  }

  setCatalog(catalog) {
    this.catalog = catalog;
    this.syncStaticSheetIcons();
  }

  cacheDOM() {
    this.elHearts = document.getElementById('hearts-row');
    this.elStaminaFill = document.getElementById('hud-stamina-fill');
    this.elDay = document.getElementById('hud-day-text');
    this.elGold = document.getElementById('hud-gold-amount');
    this.elCoinIcon = document.getElementById('hud-coin-icon');
    this.elClock = document.getElementById('hud-clock-text');
    this.elWeather = document.getElementById('hud-weather-text');
    this.elBiomeName = document.getElementById('hud-biome-name');
    this.elBiomeDot = document.getElementById('hud-biome-dot');
    this.elKeysCount = document.getElementById('hud-keys-count');
    this.elScrapCount = document.getElementById('hud-scrap-count');

    this.elHotbar = document.getElementById('stardew-hotbar');
    this.activeHotbarSlot = 0;

    this.devPanel = document.getElementById('dev-debug-panel');
    this.btnSound = document.getElementById('btn-sound-toggle');
    this.loaderStatus = document.getElementById('sprite-loader-status');
    this.dropzone = document.getElementById('sprite-dropzone');
    this.fileInput = document.getElementById('sprite-file-input');

    this.baitPopover = document.getElementById('bait-selector-popover');
    this.baitPopoverList = document.getElementById('bait-popover-list');

    this.elPrompt = document.getElementById('interact-prompt');
    this.elPromptLabel = document.getElementById('interact-label');

    this.elCastWrap = document.getElementById('cast-bar-wrap');
    this.elCastFill = document.getElementById('cast-bar-fill');
    this.elCastZone = document.getElementById('cast-zone-label');

    this.elBite = document.getElementById('bite-indicator');
    this.elBiteAlert = document.getElementById('bite-alert-img');
    this.elBiteBadge = document.getElementById('bite-badge-img') || document.querySelector('.bite-action-badge');

    this.elLevelUp = document.getElementById('levelup-banner');
    this.elLevelUpImg = document.getElementById('levelup-ribbon-img');
    this.elLevelUpText = document.getElementById('levelup-caption');

    this.elCatchBanner = document.getElementById('catch-banner');
    this.elCatchCard = document.getElementById('catch-banner-card');
    this.elCatchImg = document.getElementById('catch-banner-img');
    this.elCatchSize = document.getElementById('catch-size-badge');
    this.elCatchStars = document.getElementById('catch-rarity-stars');
    this.elCatchName = document.getElementById('catch-name-line');
    this.elCatchWeight = document.getElementById('catch-weight-val');
    this.elCatchGold = document.getElementById('catch-gold-val');

    this.elMinigame = document.getElementById('minigame-overlay');
    this.elReelPanel = document.getElementById('reel-panel');
    this.elReelRarity = document.getElementById('reel-rarity-pill');
    this.elTensionCue = document.getElementById('tension-cue-badge');
    this.elReelTopHint = document.getElementById('reel-top-hint');
    this.elTensionFrameBg = document.getElementById('tension-frame-bg');
    this.elSafeZone = document.getElementById('reel-safe-zone');
    this.elDangerIcon = document.getElementById('tension-danger-icon');
    this.elFishMarker = document.getElementById('reel-fish-marker');
    this.elFishMarkerIcon = document.getElementById('reel-fish-icon');
    this.elProgressFill = document.getElementById('reel-progress-fill');
    this.elVertFrame = document.getElementById('tension-vert-frame');
    this.elReelCrank = document.getElementById('tension-reel-crank');
    this.elReelStatus = document.getElementById('reel-tension-status');

    this.modalShop = document.getElementById('modal-shop');
    this.modalWinch = document.getElementById('modal-winch');
    this.modalQuests = document.getElementById('modal-quests');
    this.modalTrophy = document.getElementById('modal-trophy');
    this.modalPortal = document.getElementById('modal-portal');
    this.modalGuide = document.getElementById('modal-guide');
    this.elToastStack = document.getElementById('toast-stack');
  }

  syncStaticSheetIcons() {
    if (!this.catalog?.loaded) return;
    const s2 = this.catalog.sheet2;
    const s3 = this.catalog.sheet3;

    const coinUrl = s3.ui.coin1?.dataUrl || '';
    this.elCoinIcon.src = coinUrl;
    document.getElementById('catch-coin-icon').src = coinUrl;

    const ex = this.catalog?.extra || {};
    const elKeyIcon = document.getElementById('hud-key-icon');
    const elScrapIcon = document.getElementById('hud-scrap-icon');
    const elWeatherIcon = document.getElementById('hud-weather-icon');
    if (elKeyIcon && ex.key_gold) elKeyIcon.src = ex.key_gold.dataUrl;
    if (elScrapIcon && ex.scrap_gears) elScrapIcon.src = ex.scrap_gears.dataUrl;
    if (elWeatherIcon && ex.weather_sun) elWeatherIcon.src = ex.weather_sun.dataUrl;

    document.getElementById('shop-title-icon').src = s2.props.cabinFront.dataUrl;
    document.getElementById('trophy-title-icon').src = s2.props.trophyBoard.dataUrl;
    document.getElementById('portal-title-icon').src = s2.portal.vortexFrames[0]?.dataUrl || '';
  }

  bindEvents() {
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById(btn.getAttribute('data-close'))?.classList.add('hidden');
      });
    });

    [this.modalShop, this.modalWinch, this.modalQuests, this.modalTrophy, this.modalPortal, this.modalGuide].forEach((m) => {
      m.addEventListener('mousedown', (e) => {
        if (e.target === m) m.classList.add('hidden');
      });
    });

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.activateShopTab(btn.getAttribute('data-tab')));
    });

    this.marketSortMode = 'rarity-desc';
    document.querySelectorAll('.sort-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.marketSortMode = btn.getAttribute('data-sort') || 'rarity-desc';
        document.querySelectorAll('.sort-chip').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        this.cb.onRefreshModals();
      });
    });

    document.getElementById('btn-sell-all')?.addEventListener('click', () => this.cb.onSellAll());
    document.getElementById('btn-salvage-junk')?.addEventListener('click', () => this.cb.onSalvageJunk());

    document.getElementById('btn-weather-cycle')?.addEventListener('click', () => {
      this.cb.onAdvanceHour();
    });

    this.btnSound?.addEventListener('click', () => {
      const on = this.cb.onToggleSound();
      this.btnSound.textContent = `SFX: ${on ? 'ON' : 'OFF'}`;
    });

    document.getElementById('btn-help-toggle')?.addEventListener('click', () => {
      this.closeAllModals();
      this.modalGuide.classList.remove('hidden');
    });

    document.getElementById('btn-close-dev')?.addEventListener('click', () => {
      this.devPanel?.classList.add('hidden');
    });

    // QA Animation Tester Drawer
    const qaDrawer = document.getElementById('qa-tester-drawer');
    document.getElementById('btn-qa-tester')?.addEventListener('click', (e) => {
      e.stopPropagation();
      qaDrawer?.classList.toggle('hidden');
    });
    document.getElementById('btn-close-qa')?.addEventListener('click', () => {
      qaDrawer?.classList.add('hidden');
    });
    document.querySelectorAll('[data-qa-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tierId = btn.getAttribute('data-qa-tier');
        if (this.cb.onQaTriggerTier) this.cb.onQaTriggerTier(tierId);
      });
    });
    document.getElementById('btn-qa-play-all')?.addEventListener('click', () => {
      if (this.cb.onQaPlayAllTiers) this.cb.onQaPlayAllTiers();
    });
    document.getElementById('btn-qa-minigame')?.addEventListener('click', () => {
      if (this.cb.onQaTriggerMinigame) this.cb.onQaTriggerMinigame();
    });
    document.getElementById('btn-qa-levelup')?.addEventListener('click', () => {
      this.showLevelUpRibbon('Cosmic Rod Lv12!', true);
    });
    document.getElementById('btn-qa-fill-chest')?.addEventListener('click', () => {
      if (this.cb.onQaFillChest) this.cb.onQaFillChest();
    });
    document.getElementById('btn-qa-weather')?.addEventListener('click', () => {
      this.cb.onAdvanceHour();
    });

    this.fileInput?.addEventListener('change', (e) => {
      if (e.target.files?.length) this.cb.onLoadCustomSheets(e.target.files);
    });

    if (this.dropzone) {
      ['dragenter', 'dragover'].forEach((evName) => {
        this.dropzone.addEventListener(evName, (e) => {
          e.preventDefault();
          this.dropzone.classList.add('dragover');
        });
      });
      ['dragleave', 'drop'].forEach((evName) => {
        this.dropzone.addEventListener(evName, (e) => {
          e.preventDefault();
          this.dropzone.classList.remove('dragover');
        });
      });
      this.dropzone.addEventListener('drop', (e) => {
        if (e.dataTransfer?.files?.length) this.cb.onLoadCustomSheets(e.dataTransfer.files);
      });
    }
  }

  toggleDevPanel() {
    this.devPanel?.classList.toggle('hidden');
  }

  selectHotbarSlot(index, state) {
    this.activeHotbarSlot = Math.max(0, Math.min(7, index));
    if (this.activeHotbarSlot === 1) {
      this.toggleBaitPopover();
    } else {
      this.baitPopover?.classList.add('hidden');
    }
    this.renderHotbar(state);
  }

  setLoaderStatus(text, openDrawer = false) {
    if (this.loaderStatus) this.loaderStatus.textContent = text;
    if (openDrawer && this.devPanel) this.devPanel.classList.remove('hidden');
  }

  toggleBaitPopover() {
    const willOpen = this.baitPopover.classList.contains('hidden');
    if (willOpen) {
      this.cb.onRefreshModals();
      this.baitPopover.classList.remove('hidden');
    } else {
      this.baitPopover.classList.add('hidden');
    }
  }

  isAnyModalOpen() {
    return (
      !this.modalShop.classList.contains('hidden') ||
      !this.modalWinch.classList.contains('hidden') ||
      !this.modalQuests.classList.contains('hidden') ||
      !this.modalTrophy.classList.contains('hidden') ||
      !this.modalPortal.classList.contains('hidden') ||
      !this.modalGuide.classList.contains('hidden') ||
      !this.baitPopover.classList.contains('hidden')
    );
  }

  closeAllModals() {
    this.modalShop.classList.add('hidden');
    this.modalWinch.classList.add('hidden');
    this.modalQuests.classList.add('hidden');
    this.modalTrophy.classList.add('hidden');
    this.modalPortal.classList.add('hidden');
    this.modalGuide.classList.add('hidden');
    this.baitPopover.classList.add('hidden');
  }

  activateShopTab(tabName) {
    document.querySelectorAll('.tab-btn').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-tab') === tabName);
    });
    document.querySelectorAll('.tab-pane').forEach((p) => {
      p.classList.toggle('active', p.id === `pane-${tabName}`);
    });
  }

  safeRefreshModals() {
    try {
      this.cb.onRefreshModals();
    } catch (err) {
      console.error('Modal refresh error:', err);
    }
  }

  openShop(tab = 'upgrades') {
    this.closeAllModals();
    this.activateShopTab(tab);
    this.safeRefreshModals();
    this.modalShop.classList.remove('hidden');
  }

  openWinchModal(slotId) {
    this.activeWinchSlotId = slotId;
    this.closeAllModals();
    this.safeRefreshModals();
    this.modalWinch.classList.remove('hidden');
  }

  openQuestsModal() {
    this.closeAllModals();
    this.safeRefreshModals();
    this.modalQuests.classList.remove('hidden');
  }

  openTrophyModal() {
    this.closeAllModals();
    this.safeRefreshModals();
    this.modalTrophy.classList.remove('hidden');
  }

  openPortalModal() {
    this.closeAllModals();
    this.safeRefreshModals();
    this.modalPortal.classList.remove('hidden');
  }

  showToast(text) {
    const div = document.createElement('div');
    div.className = 'pixel-toast';
    div.textContent = text;
    this.elToastStack.appendChild(div);
    setTimeout(() => div.remove(), 3100);
  }

  showLevelUpRibbon(label, highTier = false) {
    const s3 = this.catalog?.sheet3?.ui;
    if (!s3) return;
    const rib = highTier ? s3.levelUpBlue : (s3.levelUpRed || s3.levelUpBlue);
    if (rib) this.elLevelUpImg.src = rib.dataUrl;
    this.elLevelUpText.textContent = label;
    this.elLevelUp.classList.remove('hidden');
    this.levelUpTimer = 2.2;
  }

  triggerRetroFlash(rarityIndex) {
    const el = document.getElementById('retro-flash-overlay');
    if (!el || rarityIndex < 3) return;
    el.classList.remove('hidden', 'flash-mid', 'flash-boss');
    void el.offsetWidth; // restart stepped CSS animation cleanly
    el.classList.add(rarityIndex >= 6 ? 'flash-boss' : 'flash-mid');
    setTimeout(() => el.classList.add('hidden'), 500);
  }

  showCatchBanner(item) {
    this.elCatchImg.src = item.sprite.dataUrl;
    this.elCatchSize.textContent = item.sizeShort;
    const starStr = item.stars > 0 ? ' ' + '★'.repeat(Math.min(5, item.stars)) : '';
    this.elCatchStars.textContent = `${item.rarityName.toUpperCase()}${starStr}`;
    this.elCatchStars.style.color = '';
    this.elCatchName.textContent = item.name;
    this.elCatchWeight.textContent = `${item.weightKg} kg`;
    this.elCatchGold.textContent =
      item.artifactRole === 'key' ? '+1 KEY' :
      item.artifactRole === 'chest' ? 'LOCKED CHEST' :
      item.artifactRole === 'map' ? 'TREASURE MAP!' :
      `+${item.goldValue} G`;

    const rIdx = item.rarityIndex || 0;
    const tierClass =
      rIdx >= 14 ? 'tier-singularity' :
      rIdx === 13 ? 'tier-paradox' :
      rIdx === 12 ? 'tier-eldritch' :
      rIdx === 11 ? 'tier-chrono' :
      rIdx === 10 ? 'tier-celestial' :
      rIdx >= 7 ? 'tier-mythic' :
      rIdx >= 5 ? 'tier-legendary' :
      rIdx === 4 ? 'tier-epic' :
      rIdx === 3 ? 'tier-rare' :
      rIdx === 2 ? 'tier-uncommon' :
      'tier-common';

    const marqueeTitle =
      rIdx >= 14 ? '✦ SINGULARITY!! ✦' :
      rIdx === 13 ? '◈ PARADOX GLITCH! ◈' :
      rIdx === 12 ? '✦ ELDRITCH HORROR! ✦' :
      rIdx === 11 ? '✦ CHRONO ANOMALY! ✦' :
      rIdx === 10 ? '★ CELESTIAL ENTITY! ★' :
      rIdx >= 7 ? '★ MYTHIC CATCH! ★' :
      rIdx >= 6 ? '★ LEGENDARY CATCH! ★' :
      rIdx === 5 ? '✦ ARTIFACT FOUND! ✦' :
      rIdx === 4 ? '✦ EPIC CATCH! ✦' :
      rIdx === 3 ? '✦ RARE CATCH! ✦' :
      rIdx === 2 ? 'NICE CATCH!' :
      'CATCH!';

    const editionClass =
      rIdx >= 12 ? 'edition-negative' :
      rIdx >= 10 ? 'edition-polychrome' :
      rIdx >= 7 ? 'edition-negative' :
      rIdx >= 5 ? 'edition-polychrome' :
      rIdx === 4 ? 'edition-holo' :
      rIdx === 3 ? 'edition-foil' :
      '';

    const editionLabel =
      rIdx >= 14 ? 'SINGULARITY' :
      rIdx === 13 ? 'PARADOX' :
      rIdx === 12 ? 'ELDRITCH' :
      rIdx >= 10 ? 'POLYCHROME' :
      rIdx >= 7 ? 'NEGATIVE' :
      rIdx >= 5 ? 'POLYCHROME' :
      rIdx === 4 ? 'HOLO' :
      rIdx === 3 ? 'FOIL' :
      '';

    const elMarquee = document.getElementById('catch-marquee-title');
    if (elMarquee) elMarquee.textContent = marqueeTitle;

    // Balatro-style popping score/edition chips above the wobbling catch card!
    const elChips = document.getElementById('catch-pop-chips');
    if (elChips) {
      elChips.innerHTML = '';
      if (editionLabel) {
        const c1 = document.createElement('span');
        c1.className = 'balatro-chip chip-edition';
        c1.textContent = `✦ ${editionLabel}`;
        elChips.appendChild(c1);
      }
      if (item.sizeShort === 'GIANT' || item.sizeShort === 'ROYAL') {
        const c2 = document.createElement('span');
        c2.className = 'balatro-chip chip-mult';
        c2.textContent = item.sizeShort === 'ROYAL' ? '×3.8 ROYAL!' : '×2.1 GIANT!';
        c2.style.animationDelay = '0.08s';
        elChips.appendChild(c2);
      }
      if (item.goldValue > 0 && !item.artifactRole) {
        const c3 = document.createElement('span');
        c3.className = 'balatro-chip chip-gold';
        c3.textContent = `+${item.goldValue} G`;
        c3.style.animationDelay = '0.14s';
        elChips.appendChild(c3);
      }
    }

    this.elCatchCard.className = `catch-retro-shell ${tierClass} ${editionClass}`.trim();
    this.elCatchBanner.classList.remove('hidden');
    // Restart Balatro elastic Joker kick + idle 3D tilt cleanly!
    void this.elCatchCard.offsetWidth;
    this.triggerRetroFlash(rIdx);
    if (rIdx >= 6 && this.cinemaFX) {
      this.cinemaFX.trigger(item);
    }
    this.catchBannerTimer = rIdx >= 6 ? 4.4 : 3.4;
  }

  getBaitIconUrl(baitIndex) {
    const baitObj = BAIT_TYPES[baitIndex];
    const cos = this.catalog?.cosmic || {};
    if (baitObj?.cosmicKey && cos[baitObj.cosmicKey]) {
      return cos[baitObj.cosmicKey].dataUrl;
    }
    const ex = this.catalog?.extra || {};
    const extraBaits = [ex.bait_worm, ex.bait_swamp_grub, ex.bait_spinner, ex.bait_deep_blue, ex.bait_royal_star].filter(Boolean);
    if (extraBaits.length > 0) {
      return extraBaits[Math.min(extraBaits.length - 1, baitIndex)]?.dataUrl || '';
    }
    const upg = this.catalog?.sheet3?.upgrades;
    return upg?.baits?.[Math.min((upg.baits.length || 1) - 1, baitIndex)]?.dataUrl || '';
  }

  getEquipmentSpriteForTrack(trackId, state) {
    const upg = this.catalog?.sheet3?.upgrades;
    const s2 = this.catalog?.sheet2;
    const ex = this.catalog?.extra || {};
    const cos = this.catalog?.cosmic || {};
    if (!upg || !s2) return '';

    const lvl = state.upgrades[trackId] || 1;
    if (trackId === 'reelStrength') {
      const allRods = [
        ex.rod_wood, ex.rod_bamboo, ex.rod_fiberglass, ex.rod_gold, ex.rod_rune,
        cos.gear_rod_celestial, cos.gear_rod_chrono, cos.gear_rod_eldritch, cos.gear_rod_singularity,
      ].filter(Boolean);
      if (allRods.length > 0) {
        const idx = Math.min(allRods.length - 1, Math.floor((lvl - 1) / 2));
        return allRods[idx]?.dataUrl || '';
      }
      const idx = Math.min(upg.rods.length - 1, Math.floor((lvl - 1) / 3));
      return upg.rods[idx]?.dataUrl || '';
    }
    if (trackId === 'castRange') {
      if (ex.hook_iron && ex.hook_gold) {
        return lvl >= 5 ? ex.hook_gold.dataUrl : ex.hook_iron.dataUrl;
      }
      const idx = Math.min(upg.hooks.length - 1, Math.floor((lvl - 1) / 3));
      return upg.hooks[idx]?.dataUrl || '';
    }
    if (trackId === 'baitPotency') {
      const baitObj = BAIT_TYPES.find((b) => b.id === state.selectedBaitId) || BAIT_TYPES[0];
      return this.getBaitIconUrl(baitObj.index);
    }
    if (trackId === 'autoEfficiency') {
      if (ex.auto_rod_idle) return ex.auto_rod_idle.dataUrl;
      const idx = lvl >= 7 ? 2 : lvl >= 4 ? 1 : 0;
      return s2.autoFisher.winchRigs[Math.min(s2.autoFisher.winchRigs.length - 1, idx)]?.dataUrl || '';
    }
    return '';
  }

  updateClockHUD(clockStr, weatherLabel, dayNum = 1, phaseName = 'day') {
    if (this.elDay) this.elDay.textContent = `Day ${dayNum}`;
    if (this.elClock) this.elClock.textContent = clockStr;
    if (this.elWeather) this.elWeather.textContent = weatherLabel;

    const elWeatherIcon = document.getElementById('hud-weather-icon');
    const ex = this.catalog?.extra || {};
    if (elWeatherIcon && ex.weather_sun) {
      const wl = String(weatherLabel || '').toLowerCase();
      let icon = ex.weather_sun;
      if (wl.includes('storm') && ex.weather_storm) icon = ex.weather_storm;
      else if (wl.includes('rain') && ex.weather_rain) icon = ex.weather_rain;
      else if ((phaseName === 'night' || wl.includes('night')) && ex.weather_night) icon = ex.weather_night;
      else if (wl.includes('cloud') && ex.weather_cloudy) icon = ex.weather_cloudy;
      if (elWeatherIcon.getAttribute('src') !== icon.dataUrl) {
        elWeatherIcon.src = icon.dataUrl;
      }
    }
  }

  renderHotbar(state) {
    if (!this.elHotbar || !this.catalog?.loaded || !state) return;
    const baitObj = BAIT_TYPES.find((b) => b.id === state.selectedBaitId) || BAIT_TYPES[0];
    const rodUrl = this.getEquipmentSpriteForTrack('reelStrength', state);
    const baitUrl = this.getBaitIconUrl(baitObj.index);
    const hookUrl = this.getEquipmentSpriteForTrack('castRange', state);

    // Group caught inventory items into stacked slots (slots 4..8)
    const grouped = [];
    const byId = new Map();
    for (const item of state.inventory || []) {
      const key = item.itemId || item.name;
      if (byId.has(key)) {
        byId.get(key).count += 1;
      } else {
        const entry = { item, count: 1 };
        byId.set(key, entry);
        grouped.push(entry);
      }
    }

    const slots = [
      {
        title: `Fishing Rod (Lv${state.upgrades.reelStrength}) — Press SPACE or Click Water to Cast`,
        icon: rodUrl,
        badge: `Lv${state.upgrades.reelStrength}`,
      },
      {
        title: `Bait: ${baitObj.name} — Click or press [2] to switch`,
        icon: baitUrl,
        badge: baitObj.id === 'worm' ? 'Worm' : baitObj.name.split(' ')[0],
      },
      {
        title: `Tackle & Hook (Lv${state.upgrades.castRange}) — Upgrade at Angler's Cabin`,
        icon: hookUrl,
        badge: `Lv${state.upgrades.castRange}`,
      },
    ];

    for (let i = 0; i < 5; i++) {
      const g = grouped[i];
      if (g) {
        slots.push({
          title: `${g.item.name} (${g.item.rarityName}, ${g.item.goldValue}G) — Sell at Loot Chest or Cabin`,
          icon: g.item.sprite?.dataUrl || '',
          badge: g.count > 1 ? `${g.count}` : '',
          isItem: true,
        });
      } else {
        slots.push({ title: `Inventory Slot ${i + 4} (Empty)`, icon: '', badge: '' });
      }
    }

    this.elHotbar.innerHTML = '';
    slots.forEach((sl, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `hotbar-slot ${this.activeHotbarSlot === idx ? 'selected' : ''}`;
      btn.title = sl.title;
      btn.innerHTML = `
        <span class="hotbar-key">${idx + 1}</span>
        ${sl.icon ? `<img src="${sl.icon}" alt="" />` : ''}
        ${sl.badge ? `<span class="hotbar-stack">${sl.badge}</span>` : ''}
      `;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.selectHotbarSlot(idx, state);
      });
      this.elHotbar.appendChild(btn);
    });
  }

  refreshHUD(state, autoSystem) {
    if (!this.catalog?.loaded) return;
    const s3 = this.catalog.sheet3;

    if (this.elGold) this.elGold.textContent = state.gold.toLocaleString();
    const coinSpr = state.gold >= 500 ? s3.ui.coin10 : state.gold >= 150 ? s3.ui.coin5 : s3.ui.coin1;
    if (coinSpr && this.elCoinIcon) this.elCoinIcon.src = coinSpr.dataUrl;

    if (this.elKeysCount) this.elKeysCount.textContent = `${state.keys || 0}`;
    if (this.elScrapCount) this.elScrapCount.textContent = `${state.scrap || 0}`;

    const biome = BIOMES.find((b) => b.id === state.currentBiomeId) || BIOMES[0];
    if (this.elBiomeName) this.elBiomeName.textContent = biome.name;
    if (this.elBiomeDot) this.elBiomeDot.style.background = biome.swatch;

    const totalLevels =
      state.upgrades.reelStrength +
      state.upgrades.castRange +
      state.upgrades.baitPotency +
      state.upgrades.autoEfficiency;
    const trophyCount = Object.keys(state.unlockedTrophies).length;
    const halfHeartsTotal = Math.min(16, 6 + Math.floor((totalLevels - 4) * 0.6) + trophyCount);

    if (this.elHearts) {
      this.elHearts.innerHTML = '';
      for (let i = 0; i < 8; i++) {
        const img = document.createElement('img');
        img.className = 'heart-icon';
        const rem = halfHeartsTotal - i * 2;
        img.src =
          rem >= 2 ? s3.ui.heartFull?.dataUrl :
          rem === 1 ? s3.ui.heartHalf?.dataUrl :
          s3.ui.heartEmpty?.dataUrl;
        img.alt = '';
        this.elHearts.appendChild(img);
      }
    }

    if (this.elStaminaFill) {
      this.elStaminaFill.style.width = '100%';
    }

    this.renderHotbar(state);
  }

  renderShopAndModals(state) {
    if (!this.catalog?.loaded) return;
    const upgSprites = this.catalog.sheet3.upgrades;
    const s2 = this.catalog.sheet2;
    const pool = this.catalog.lootCatalog;

    // 0. Bait Selector Popover
    this.baitPopoverList.innerHTML = '';
    BAIT_TYPES.forEach((b) => {
      const unlocked = state.upgrades.baitPotency >= b.unlockLvl;
      const baitIcon = this.getBaitIconUrl(b.index);
      const btn = document.createElement('button');
      btn.className = `bait-row-btn ${state.selectedBaitId === b.id ? 'selected' : ''}`;
      btn.disabled = !unlocked;
      btn.innerHTML = `
        <img src="${baitIcon}" alt="" />
        <div>
          <div><strong>${b.name}</strong></div>
          <div style="font-size:9px;color:#593826">
            ${unlocked ? `Luck +${Math.round(b.luckBonus * 100)}% • Bite +${Math.round(b.biteBonus * 100)}%` : `Unlocks at Bait Lv${b.unlockLvl}`}
          </div>
        </div>
      `;
      if (unlocked) {
        btn.addEventListener('click', () => {
          this.cb.onSelectBait(b.id);
          this.baitPopover.classList.add('hidden');
        });
      }
      this.baitPopoverList.appendChild(btn);
    });

    // 1. Equipped Tackle Bar
    const showcase = document.getElementById('equipment-showcase');
    const rIdx = Math.min(upgSprites.rods.length - 1, Math.floor((state.upgrades.reelStrength - 1) / 3));
    const reelIdx = Math.min(upgSprites.reels.length - 1, Math.floor((state.upgrades.reelStrength - 1) / 3));
    const hookIdx = Math.min(upgSprites.hooks.length - 1, Math.floor((state.upgrades.castRange - 1) / 3));
    const lineIdx = Math.min(upgSprites.lines.length - 1, Math.floor((state.upgrades.reelStrength - 1) / 4));
    showcase.innerHTML = `
      <span class="equip-chip"><img src="${upgSprites.rods[rIdx]?.dataUrl || ''}" alt=""/> Rod Tier ${rIdx + 1}</span>
      <span class="equip-chip"><img src="${upgSprites.reels[reelIdx]?.dataUrl || ''}" alt=""/> Reel Tier ${reelIdx + 1}</span>
      <span class="equip-chip"><img src="${upgSprites.hooks[hookIdx]?.dataUrl || ''}" alt=""/> Hook Tier ${hookIdx + 1}</span>
      <span class="equip-chip"><img src="${upgSprites.lines[lineIdx]?.dataUrl || ''}" alt=""/> Spool Tier ${lineIdx + 1}</span>
    `;

    // 2. Upgrades Grid
    const upgList = document.getElementById('upgrade-cards-list');
    upgList.innerHTML = '';
    UPGRADE_TRACKS.forEach((track) => {
      const lvl = state.upgrades[track.id] || 1;
      const isMax = lvl >= track.maxLevel;
      const cost = getUpgradeCost(track, lvl);
      const canAfford = state.gold >= cost && !isMax;
      const iconUrl = this.getEquipmentSpriteForTrack(track.id, state);

      const card = document.createElement('div');
      card.className = 'upgrade-card';
      card.innerHTML = `
        <div class="upgrade-card-top">
          <div class="upgrade-icon-box"><img src="${iconUrl}" alt="" /></div>
          <div class="upgrade-info">
            <h3>${track.name}</h3>
            <p>${track.description}</p>
          </div>
        </div>
        <div class="upgrade-card-bottom">
          <span class="upgrade-lvl-stat">Lv ${lvl}/${track.maxLevel} • ${track.statFormat(lvl)}</span>
          <button class="wood-action-btn ${canAfford ? 'accent' : ''}" ${!canAfford ? 'disabled' : ''}>
            ${isMax ? 'MAXED' : `Upgrade (${cost}g)`}
          </button>
        </div>
      `;
      if (!isMax) {
        card.querySelector('button').addEventListener('click', () => this.cb.onBuyUpgrade(track.id));
      }
      upgList.appendChild(card);
    });

    // 3. Fish & Junk Market Tab
    document.getElementById('shop-fish-count').textContent = `${state.inventory.length}`;
    const totalGold = state.inventory.reduce((sum, f) => sum + f.goldValue, 0);
    const junkItems = state.inventory.filter((f) => f.category === 'junk');
    document.getElementById('basket-total-gold').textContent = `${totalGold.toLocaleString()}g`;
    document.getElementById('btn-sell-all').disabled = state.inventory.length === 0;
    document.getElementById('btn-salvage-junk').disabled = junkItems.length === 0;

    const invList = document.getElementById('inventory-fish-list');
    invList.innerHTML = '';
    if (state.inventory.length === 0) {
      invList.innerHTML = `<div class="empty-state-box">Your basket is empty. Cast off the pier, sail your rowboat, or empty the Dock Crate!</div>`;
    } else {
      const sortMode = this.marketSortMode || 'rarity-desc';
      const sortedInv = state.inventory.slice();
      if (sortMode === 'rarity-desc') {
        sortedInv.sort((a, b) => (b.rarityIndex - a.rarityIndex) || (b.goldValue - a.goldValue));
      } else if (sortMode === 'rarity-asc') {
        sortedInv.sort((a, b) => (a.rarityIndex - b.rarityIndex) || (a.goldValue - b.goldValue));
      } else if (sortMode === 'gold-desc') {
        sortedInv.sort((a, b) => (b.goldValue - a.goldValue) || (b.rarityIndex - a.rarityIndex));
      } else if (sortMode === 'weight-desc') {
        sortedInv.sort((a, b) => (b.weightKg - a.weightKg) || (b.rarityIndex - a.rarityIndex));
      } else {
        sortedInv.reverse();
      }

      sortedInv.forEach((item) => {
        const catalogEntry = pool.find((p) => p.id === item.itemId) || pool[0];
        const sprUrl = item.sprite?.dataUrl || catalogEntry?.sprite?.dataUrl || '';
        const isJunk = item.category === 'junk';
        const rIdx = item.rarityIndex || 0;
        const rColor = item.rarityColor || catalogEntry?.rarityColor || '#8d99ae';
        const row = document.createElement('div');
        row.className = `fish-inv-row ${rIdx >= 6 ? 'row-high-tier' : ''}`.trim();
        row.style.setProperty('--row-accent', rColor);
        row.innerHTML = `
          <div class="fish-inv-left">
            <img src="${sprUrl}" alt="" />
            <div>
              <div class="fish-inv-title">[${item.sizeShort}] ${item.name}</div>
              <div class="fish-inv-sub"><span class="fish-rarity-pill">${item.rarityName.toUpperCase()}</span>${item.weightKg} kg ${isJunk ? `• ${item.scrapYield || 2} Scrap` : ''}</div>
            </div>
          </div>
          <button class="wood-action-btn accent">Sell +${item.goldValue}g</button>
        `;
        row.querySelector('button').addEventListener('click', () => this.cb.onSellOne(item.uid));
        invList.appendChild(row);
      });
    }

    // 4. Chests & Workbench Tab (Sheet 1 Locked Chests + Keys + Scrap Workbench!)
    const chests = state.lockedChests || [];
    document.getElementById('shop-chest-count').textContent = `${chests.length}`;
    document.getElementById('workbench-resources-bar').innerHTML = `
      <span>Chest Keys: <strong>${state.keys || 0}</strong></span>
      <span>Scrap Parts: <strong>${state.scrap || 0}</strong></span>
      <span>Winch Gear Kits: <strong>${state.winchTokens || 0}</strong></span>
      <span>Junk in Basket: <strong>${junkItems.length}</strong></span>
    `;

    const chestList = document.getElementById('chest-vault-list');
    chestList.innerHTML = '';
    if (chests.length === 0) {
      chestList.innerHTML = `<div class="empty-state-box">No locked chests right now. Fish in deep shelves, Treasure Whirlpools, or deploy a Crimson Relic Drone!</div>`;
    } else {
      chests.forEach((ch) => {
        const entry = pool.find((p) => p.id === ch.itemId) || pool[pool.length - 1];
        const canOpen = (state.keys || 0) >= 1;
        const row = document.createElement('div');
        row.className = 'fish-inv-row';
        row.innerHTML = `
          <div class="fish-inv-left">
            <img src="${entry ? entry.sprite.dataUrl : ''}" alt="" />
            <div>
              <div class="fish-inv-title">${ch.name}</div>
              <div class="fish-inv-sub">Contains Gold, Scrap &amp; Rare Tackle</div>
            </div>
          </div>
          <button class="wood-action-btn ${canOpen ? 'accent' : ''}" ${!canOpen ? 'disabled' : ''}>
            ${canOpen ? 'Unlock (1 Key)' : 'Need 1 Key'}
          </button>
        `;
        if (canOpen) {
          row.querySelector('button').addEventListener('click', () => this.cb.onUnlockChest(ch.uid));
        }
        chestList.appendChild(row);
      });
    }

    const recipeGrid = document.getElementById('workbench-recipes-list');
    recipeGrid.innerHTML = '';
    WORKBENCH_RECIPES.forEach((rec) => {
      const canCraft = (state.scrap || 0) >= rec.scrapCost;
      const card = document.createElement('div');
      card.className = 'upgrade-card';
      card.innerHTML = `
        <div class="upgrade-info">
          <h3>${rec.name}</h3>
          <p>${rec.desc}</p>
        </div>
        <div class="upgrade-card-bottom">
          <span class="upgrade-lvl-stat">Cost: ${rec.scrapCost} Scrap</span>
          <button class="wood-action-btn ${canCraft ? 'accent' : ''}" ${!canCraft ? 'disabled' : ''}>
            Craft
          </button>
        </div>
      `;
      if (canCraft) {
        card.querySelector('button').addEventListener('click', () => this.cb.onCraftRecipe(rec.id));
      }
      recipeGrid.appendChild(card);
    });

    // 5. Bestiary Codex Tab
    const caughtCount = Object.keys(state.caughtSpecies).length;
    document.getElementById('shop-codex-count').textContent = `${caughtCount}/${pool.length}`;
    const codexGrid = document.getElementById('codex-species-grid');
    codexGrid.innerHTML = '';
    pool.forEach((entry) => {
      const record = state.caughtSpecies[entry.id];
      const rarity = RARITY_TIERS[entry.rarityIndex] || RARITY_TIERS[1];
      const card = document.createElement('div');
      card.className = `codex-card ${record ? '' : 'locked'}`;
      card.innerHTML = `
        <img src="${entry.sprite.dataUrl}" alt="" />
        <div class="codex-name">${record ? entry.name : '???'}</div>
        <div class="codex-meta">${rarity.name}</div>
        <div class="codex-meta">${record ? `Best: ${record.maxWeight}kg (${record.count}x)` : 'Undiscovered'}</div>
      `;
      codexGrid.appendChild(card);
    });

    // 6. Individual Pier / Shore Winch Slot Builder & Drone Specialization Modal!
    const slotDef = WINCH_SLOT_DEFS[this.activeWinchSlotId] || WINCH_SLOT_DEFS[0];
    const slotState = state.winchSlots[this.activeWinchSlotId] || { built: false, tier: 1, mode: 'speed' };
    document.getElementById('winch-modal-title').textContent = slotDef.name;
    const winchBody = document.getElementById('winch-modal-body');

    if (!slotState.built) {
      const hasToken = (state.winchTokens || 0) > 0;
      const canBuild = hasToken || state.gold >= slotDef.buildCost;
      winchBody.innerHTML = `
        <div style="display:flex;align-items:center;gap:14px;padding:12px;background:var(--parchment-card);border:2px solid var(--wood-border)">
          <img src="${s2.autoFisher.winchRigs[0].dataUrl}" style="width:52px;height:52px;object-fit:contain" alt="" />
          <div style="flex:1">
            <h3 style="font-size:12px;margin-bottom:4px">Construct Autonomous Winch</h3>
            <p style="font-size:10px;color:#593826;line-height:1.4">
              Anchors a mechanical winch &amp; hovering drone at <strong>${slotDef.name}</strong>, depositing idle catches into the Dock Crate.
            </p>
          </div>
          <button id="btn-build-winch-now" class="wood-action-btn ${canBuild ? 'accent' : ''}" ${!canBuild ? 'disabled' : ''}>
            ${hasToken ? 'Build (Use 1 Gear Kit)' : `Build (${slotDef.buildCost}g)`}
          </button>
        </div>
      `;
      if (canBuild) {
        document.getElementById('btn-build-winch-now').addEventListener('click', () => {
          this.cb.onBuildWinchSlot(this.activeWinchSlotId);
        });
      }
    } else {
      const tier = slotState.tier || 1;
      const isMaxTier = tier >= 3;
      const upgCost = tier === 1 ? 85 : 190;
      const hasToken = (state.winchTokens || 0) > 0;
      const canUpg = !isMaxTier && (hasToken || state.gold >= upgCost);
      const rigSpr = s2.autoFisher.winchRigs[Math.min(2, tier - 1)];

      winchBody.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;background:var(--parchment-card);border:2px solid var(--wood-border);margin-bottom:12px">
          <div style="display:flex;align-items:center;gap:12px">
            <img src="${rigSpr.dataUrl}" style="width:48px;height:48px;object-fit:contain" alt="" />
            <div>
              <div style="font-size:12px;font-weight:700">Winch Mechanism — Tier ${tier}/3</div>
              <div style="font-size:10px;color:#593826">Each tier boosts cast speed &amp; deeper shelf reach</div>
            </div>
          </div>
          <button id="btn-upg-winch-tier" class="wood-action-btn ${canUpg ? 'accent' : ''}" ${!canUpg ? 'disabled' : ''}>
            ${isMaxTier ? 'MAX TIER' : hasToken ? 'Upgrade (1 Gear Kit)' : `Upgrade (${upgCost}g)`}
          </button>
        </div>
        <div style="font-size:11px;font-weight:700;margin-bottom:4px">Select Hovering Drone Specialization:</div>
        <div class="drone-modes-row" id="winch-drone-modes"></div>
      `;
      if (canUpg) {
        document.getElementById('btn-upg-winch-tier').addEventListener('click', () => {
          this.cb.onUpgradeWinchSlot(this.activeWinchSlotId);
        });
      }
      const modesWrap = document.getElementById('winch-drone-modes');
      DRONE_MODES.forEach((dm) => {
        const dSpr = s2.autoFisher.drones[Math.min(s2.autoFisher.drones.length - 1, dm.droneSpriteIdx)];
        const b = document.createElement('button');
        b.className = `drone-mode-btn ${slotState.mode === dm.id ? 'active' : ''}`;
        b.innerHTML = `
          <img src="${dSpr ? dSpr.dataUrl : ''}" alt="" />
          <strong>${dm.name}</strong>
          <span style="color:#593826;line-height:1.3">${dm.desc}</span>
        `;
        b.addEventListener('click', () => this.cb.onSetWinchMode(this.activeWinchSlotId, dm.id));
        modesWrap.appendChild(b);
      });
    }

    // 7. Village Quest Board Modal!
    const qStack = document.getElementById('quest-cards-stack');
    qStack.innerHTML = '';
    (state.activeQuests || []).forEach((q) => {
      const done = q.progress >= q.target;
      const rewardParts = [`+${q.rewardGold}g`];
      if (q.rewardScrap > 0) rewardParts.push(`+${q.rewardScrap} Scrap`);
      if (q.rewardKeys > 0) rewardParts.push(`+${q.rewardKeys} Key`);

      const div = document.createElement('div');
      div.className = 'quest-card';
      div.innerHTML = `
        <div>
          <div style="font-size:12px;font-weight:700;margin-bottom:3px">${q.title}</div>
          <div style="font-size:10px;color:#593826;margin-bottom:4px">${q.desc}</div>
          <div style="font-size:10px;color:#1f6e46;font-weight:700">
            Progress: ${Math.min(q.progress, q.target)}/${q.target} • Reward: ${rewardParts.join(' • ')}
          </div>
        </div>
        <button class="wood-action-btn ${done ? 'accent' : ''}" ${!done ? 'disabled' : ''}>
          ${done ? 'Claim Reward' : 'In Progress'}
        </button>
      `;
      if (done) {
        div.querySelector('button').addEventListener('click', () => this.cb.onClaimQuest(q.id));
      }
      qStack.appendChild(div);
    });

    // 8. Trophy Board & Rift Portal Modals
    const buffs = this.cb.getTrophyBuffs();
    document.getElementById('trophy-active-buffs').innerHTML = `
      <span>Museum Buffs:</span>
      <span>Coin Value +${Math.round((buffs.goldMult || 0) * 100)}%</span>
      <span>Rare Luck +${Math.round((buffs.luckBonus || 0) * 100)}%</span>
      <span>Bite Speed +${Math.round((buffs.biteSpeed || 0) * 100)}%</span>
      <span>Auto Speed +${Math.round((buffs.autoSpeed || 0) * 100)}%</span>
    `;

    const plaqueGrid = document.getElementById('trophy-plaques-grid');
    plaqueGrid.innerHTML = '';
    TROPHY_PLAQUES.forEach((pl, idx) => {
      const mounted = state.unlockedTrophies[pl.id];
      const entry = pool.find((p) => p.id === mounted?.itemId) || pool[Math.min(pool.length - 1, idx * 6)];
      const div = document.createElement('div');
      div.className = `trophy-plaque ${mounted ? 'mounted' : ''}`;
      div.innerHTML = `
        <div class="trophy-frame">
          <img src="${entry ? entry.sprite.dataUrl : ''}" alt="" />
        </div>
        <div class="trophy-details">
          <h4>${pl.title}</h4>
          <p>${mounted ? `Mounted: ${mounted.fishName} (${mounted.weightKg}kg)` : pl.requirementText}</p>
          <div class="trophy-buff-line">${pl.buffLabel} ${mounted ? '[ACTIVE]' : '[LOCKED]'}</div>
        </div>
      `;
      plaqueGrid.appendChild(div);
    });

    const portalGrid = document.getElementById('portal-biomes-grid');
    portalGrid.innerHTML = '';
    BIOMES.forEach((b) => {
      const unlocked = this.cb.isBiomeUnlocked(b);
      const isCurrent = state.currentBiomeId === b.id;
      const card = document.createElement('div');
      card.className = `biome-card ${isCurrent ? 'current' : ''}`;
      card.innerHTML = `
        <div>
          <div class="biome-card-head">
            <h3>${b.name}</h3>
            <span class="biome-swatch" style="background:${b.swatch}"></span>
          </div>
          <p style="margin-top:6px">${b.description}</p>
        </div>
        <div>
          <div class="biome-req" style="margin-bottom:8px">
            ${unlocked ? `Attuned (${caughtCount}/${pool.length} logged)` : `Milestone: ${b.unlockHint}`}
          </div>
          <button class="wood-action-btn ${unlocked && !isCurrent ? 'accent' : ''}" ${!unlocked || isCurrent ? 'disabled' : ''}>
            ${isCurrent ? 'Active Realm' : unlocked ? `Shift to ${b.name}` : 'Locked'}
          </button>
        </div>
      `;
      if (unlocked && !isCurrent) {
        card.querySelector('button').addEventListener('click', () => {
          this.cb.onSelectBiome(b.id);
          this.closeAllModals();
        });
      }
      portalGrid.appendChild(card);
    });
  }

  projectToScreen(x, y, z, camera) {
    this.projVec.set(x, y, z);
    this.projVec.project(camera);
    return {
      sx: (this.projVec.x * 0.5 + 0.5) * window.innerWidth,
      sy: (-this.projVec.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  updateDynamicOverlays(dt, camera, player, nearestInteract, state) {
    if (this.cinemaFX?.active) {
      this.cinemaFX.update(dt);
    }
    if (this.catchBannerTimer > 0) {
      this.catchBannerTimer -= dt;
      if (this.catchBannerTimer <= 0) this.elCatchBanner.classList.add('hidden');
    }
    if (this.levelUpTimer > 0) {
      this.levelUpTimer -= dt;
      if (this.levelUpTimer <= 0) this.elLevelUp.classList.add('hidden');
    }

    const s3ui = this.catalog?.sheet3?.ui;

    // 1. High-Contrast World Interaction Prompt positioned strictly ABOVE the target object (never covering sprite or player!)
    if (nearestInteract && !this.isAnyModalOpen() && (player.state === FISHING_STATES.IDLE || player.state === FISHING_STATES.WALKING)) {
      const targetX = nearestInteract.x !== undefined ? nearestInteract.x : player.x;
      const targetZ = nearestInteract.z !== undefined ? nearestInteract.z : player.z;
      const targetH = nearestInteract.promptHeight || 2.55;
      const { sx, sy } = this.projectToScreen(targetX, 0.30 + targetH, targetZ, camera);
      this.elPrompt.style.left = `${Math.round(sx)}px`;
      this.elPrompt.style.top = `${Math.round(sy - 10)}px`;
      this.elPromptLabel.textContent = nearestInteract.label;
      this.elPrompt.classList.remove('hidden');
    } else {
      this.elPrompt.classList.add('hidden');
    }

    // 2. Cast Power Gauge
    if (player.state === FISHING_STATES.CASTING && player.castCharging) {
      const { sx, sy } = this.projectToScreen(player.x, player.y + 2.2, player.z, camera);
      this.elCastWrap.style.left = `${sx}px`;
      this.elCastWrap.style.top = `${sy}px`;
      this.elCastFill.style.width = `${Math.round(player.castPower * 100)}%`;

      const maxDist = player.getMaxCastDistance(state.upgrades, this.cb.getTrophyBuffs());
      const dist = (player.inBoat ? 1.8 : 2.4) + (maxDist - 2.4) * player.castPower;
      const estX = player.x + player.castDirX * dist;
      const estZ = player.z + player.castDirZ * dist;
      const zone = player.lake.getDepthZone(estX, estZ);
      const zoneNames = ['Shallows', 'Mid Waters', 'Deep Shelf', 'Abyssal Trench'];
      const zoneCols = ['#52d681', '#4bb3fd', '#ffb627', '#c76dff'];
      this.elCastZone.textContent = zoneNames[zone];
      this.elCastFill.style.background = zoneCols[zone];
      this.elCastWrap.classList.remove('hidden');
    } else {
      this.elCastWrap.classList.add('hidden');
    }

    // 3. Bite (! + HIT!) Popup
    if (player.state === FISHING_STATES.NIBBLING && player.nibbleStage === 'BITE_ACTIVE' && s3ui && this.elBite) {
      const { sx, sy } = this.projectToScreen(player.bobber.x, player.bobber.y + 0.55, player.bobber.z, camera);
      this.elBite.style.left = `${sx}px`;
      this.elBite.style.top = `${sy}px`;
      const isBoss = player.pendingCatch && player.pendingCatch.rarityIndex >= 6;
      const alertSpr = isBoss ? s3ui.alertRed : s3ui.alertYellow;
      if (this.elBiteAlert && alertSpr?.dataUrl) this.elBiteAlert.src = alertSpr.dataUrl;
      if (this.elBiteBadge && s3ui.badgeHit?.dataUrl) this.elBiteBadge.src = s3ui.badgeHit.dataUrl;
      this.elBite.classList.remove('hidden');
    } else if (this.elBite) {
      this.elBite.classList.add('hidden');
    }

    // 4. Horizontal Tension Bar + Two-Phase Boss Thrash Warning!
    if (player.state === FISHING_STATES.FIGHTING && player.pendingCatch && this.elMinigame) {
      this.elMinigame.classList.remove('hidden');
      const item = player.pendingCatch;
      const isBoss = item.rarityIndex >= 6;
      const thrashing = player.reel.thrashing;

      this.elReelPanel?.classList.toggle('boss-fight', isBoss && !thrashing);
      this.elReelPanel?.classList.toggle('thrash-alert', thrashing);

      if (this.elReelRarity) {
        this.elReelRarity.textContent = `${item.rarityName.toUpperCase()} (${item.sizeShort})`;
      }

      if (this.elSafeZone) {
        this.elSafeZone.style.left = `${player.reel.barPos * 100}%`;
        this.elSafeZone.style.width = `${player.reel.barWidth * 100}%`;
      }
      if (this.elFishMarker) {
        this.elFishMarker.style.left = `${player.reel.fishPos * 100}%`;
      }

      const inZone =
        player.reel.fishPos >= player.reel.barPos - 0.03 &&
        player.reel.fishPos <= player.reel.barPos + player.reel.barWidth + 0.03;

      this.elSafeZone?.classList.toggle('slipping', !inZone || thrashing);
      this.elDangerIcon?.classList.toggle('active', thrashing || !inZone || player.reel.progress < 0.25);

      if (thrashing) {
        if (this.elTensionCue) this.elTensionCue.textContent = 'RELEASE!';
        if (this.elReelTopHint) this.elReelTopHint.textContent = 'RELEASE SPACE!';
        if (this.elReelStatus) this.elReelStatus.textContent = 'BOSS THRASHING! RELEASE LINE!';
      } else {
        const needHold = player.reel.fishPos > player.reel.barPos + player.reel.barWidth * 0.5;
        if (this.elTensionCue) {
          this.elTensionCue.textContent = inZone ? 'PULL!' : (needHold ? 'HOLD!' : 'EASE!');
        }
        if (this.elReelTopHint) this.elReelTopHint.textContent = 'HOLD SPACE / LMB';
        if (this.elReelStatus) {
          this.elReelStatus.textContent = inZone ? 'REELING IN STEADILY!' : 'KEEP FISH INSIDE BAR!';
        }
      }

      if (this.elProgressFill) {
        this.elProgressFill.style.height = `${Math.round(player.reel.progress * 100)}%`;
      }

      if (inZone && !thrashing && this.elReelCrank) {
        this.crankAngle = (this.crankAngle + dt * 520) % 360;
        this.elReelCrank.style.transform = `rotate(${Math.round(this.crankAngle / 30) * 30}deg)`;
      }
    } else if (this.elMinigame) {
      this.elMinigame.classList.add('hidden');
    }
  }
}
