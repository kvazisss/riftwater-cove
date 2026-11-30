import * as THREE from 'three';
import {
  BIOMES,
  RARITY_TIERS,
  BAIT_TYPES,
  DRONE_MODES,
  WORKBENCH_RECIPES,
  UPGRADE_TRACKS,
  UNIQUE_RODS,
  CRAFTABLE_REELS,
  CRAFTABLE_LINES,
  CRAFTABLE_BAITS,
  evaluateCraftRecipe,
  getWorkbenchStatus,
  getUpgradeCost,
} from '../data/gameData.js';
import { WINCH_SLOT_DEFS, getAutoRodCycleSec, getBiomeWinchCosts } from '../entities/AutoFisherSystem.js';
import { FISHING_STATES } from '../entities/PlayerController.js';
import { CatchCinemaFX } from './CatchCinemaFX.js';
import {
  t,
  tBiome,
  tRarity,
  tSizeShort,
  tWeather,
  tUpgrade,
  tUpgradeStat,
  tBait,
  tQuest,
  tRecipe,
  tDroneMode,
  tItemName,
  tRod,
  tGear,
  tRodBonuses,
  toggleLang,
  applyDomTranslations,
} from '../i18n.js';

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
    this.selectedMarketUid = null;
    this.lockedFishUids = new Set();
    this._lastShopState = null;
    this.codexTierFilter = 'all';
    this.codexStatusFilter = 'all';
    this.codexOrderDesc = false;
    this.codexSelectedId = null;
    this.rodSourceFilter = 'all';
    this.gearCatFilter = 'reel';
    this.wbCatFilter = 'rod';
    this.chestFilter = 'all';
    this.hudStatsMode = (() => {
      try {
        const s = localStorage.getItem('riftwater_stats_mode_v1');
        if (s === 'hidden' || s === 'compact' || s === 'detailed') return s;
      } catch { /* ignore */ }
      return 'compact';
    })();

    this.cacheDOM();
    this.bindEvents();
    this.syncStaticSheetIcons();
    applyDomTranslations();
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
    this.modalFisherman = document.getElementById('modal-fisherman');
    this.modalCabinAquarium = document.getElementById('modal-cabin-aquarium');
    this.modalCabinTv = document.getElementById('modal-cabin-tv');
    this.modalCatchOdds = document.getElementById('modal-catch-odds');
    this.modalPortal = document.getElementById('modal-portal');
    this.modalLeaderboard = document.getElementById('modal-leaderboard');
    this.modalGuide = document.getElementById('modal-guide');
    this.mainMenuOverlay = document.getElementById('main-menu-overlay');
    this.tutorialBanner = document.getElementById('tutorial-banner');
    this.elToastStack = document.getElementById('toast-stack');
    this.elQuestTrackerList = document.getElementById('hqt-list');
    this.elQuestTrackerCount = document.getElementById('hqt-count');
    this._fishermanEnvState = null;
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
    document.getElementById('portal-title-icon').src = s2.portal.vortexFrames[0]?.dataUrl || '';
  }

  bindEvents() {
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById(btn.getAttribute('data-close'))?.classList.add('hidden');
      });
    });

    [this.modalShop, this.modalWinch, this.modalQuests, this.modalPortal, this.modalLeaderboard, this.modalGuide].forEach((m) => {
      if (!m) return;
      m.addEventListener('mousedown', (e) => {
        if (e.target === m) m.classList.add('hidden');
      });
    });

    document.querySelectorAll('.tab-btn[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => this.activateShopTab(btn.getAttribute('data-tab')));
    });

    document.getElementById('btn-lb-save-name')?.addEventListener('click', () => {
      const inp = document.getElementById('lb-player-name-input');
      if (inp && this.cb.onSavePlayerName) {
        this.cb.onSavePlayerName(inp.value.trim());
      }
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

    document.getElementById('btn-scale-lock')?.addEventListener('click', () => {
      if (!this.selectedMarketUid) return;
      if (this.lockedFishUids.has(this.selectedMarketUid)) {
        this.lockedFishUids.delete(this.selectedMarketUid);
      } else {
        this.lockedFishUids.add(this.selectedMarketUid);
      }
      if (this._lastShopState) this.renderShopAndModals(this._lastShopState);
    });

    document.getElementById('btn-scale-sell')?.addEventListener('click', () => {
      if (!this.selectedMarketUid || this.lockedFishUids.has(this.selectedMarketUid)) return;
      this.cb.onSellOne(this.selectedMarketUid);
    });

    // Bestiary Achievement Book Controls
    document.querySelectorAll('[data-codex-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.codexStatusFilter = btn.getAttribute('data-codex-status') || 'all';
        document.querySelectorAll('[data-codex-status]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        if (this._lastShopState) this.renderShopAndModals(this._lastShopState);
      });
    });

    document.querySelectorAll('[data-rod-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.rodSourceFilter = btn.getAttribute('data-rod-filter') || 'all';
        document.querySelectorAll('[data-rod-filter]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        if (this._lastShopState) this.renderRodsTab(this._lastShopState);
      });
    });

    document.querySelectorAll('[data-gear-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.gearCatFilter = btn.getAttribute('data-gear-cat') || 'reel';
        document.querySelectorAll('[data-gear-cat]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        if (this._lastShopState) this.renderGearCraftTab(this._lastShopState);
      });
    });

    document.querySelectorAll('[data-wb-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.wbCatFilter = btn.getAttribute('data-wb-cat') || 'rod';
        document.querySelectorAll('[data-wb-cat]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        if (this._lastShopState) this.renderWorkbenchTab(this._lastShopState);
      });
    });

    document.querySelectorAll('[data-chest-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.chestFilter = btn.getAttribute('data-chest-filter') || 'all';
        document.querySelectorAll('[data-chest-filter]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        if (this._lastShopState) this.renderChestTab(this._lastShopState);
      });
    });

    document.getElementById('btn-codex-order')?.addEventListener('click', (e) => {
      this.codexOrderDesc = !this.codexOrderDesc;
      e.currentTarget.textContent = this.codexOrderDesc ? t('codex_order_desc') : t('codex_order_asc');
      if (this._lastShopState) this.renderShopAndModals(this._lastShopState);
    });

    document.getElementById('btn-open-menu')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openMainMenu(this._lastHudState || this._lastShopState);
    });

    document.getElementById('btn-mm-play')?.addEventListener('click', () => {
      this.closeMainMenu();
      if (this._lastHudState) this.renderTutorial(this._lastHudState.tutorialStep ?? 0);
    });

    let mmResetArmed = false;
    document.getElementById('btn-mm-new')?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      if (!mmResetArmed) {
        mmResetArmed = true;
        btn.textContent = t('mm_new_confirm');
        setTimeout(() => {
          mmResetArmed = false;
          btn.textContent = t('mm_new_game');
        }, 3500);
        return;
      }
      if (this.cb.onQaResetProgress) this.cb.onQaResetProgress();
    });

    document.getElementById('btn-mm-guide')?.addEventListener('click', () => {
      this.closeMainMenu();
      this.modalGuide?.classList.remove('hidden');
    });

    document.getElementById('btn-mm-sound')?.addEventListener('click', (e) => {
      const on = this.cb.onToggleSound ? this.cb.onToggleSound() : true;
      e.currentTarget.textContent = on ? t('mm_sound_on') : t('mm_sound_off');
      if (this.btnSound) this.btnSound.textContent = `SFX: ${on ? 'ON' : 'OFF'}`;
    });

    document.getElementById('btn-mm-lang')?.addEventListener('click', () => {
      toggleLang();
      if (this._lastHudState) {
        this.refreshHUD(this._lastHudState);
        this.updateMainMenuLabels(this._lastHudState);
        this.renderTutorial(this._lastHudState.tutorialStep ?? 0);
      }
      if (this._lastShopState) this.renderShopAndModals(this._lastShopState);
      if (this.cb.onRefreshModals) this.cb.onRefreshModals();
    });

    document.getElementById('btn-tut-skip')?.addEventListener('click', () => {
      if (this.cb.onTutorialAdvance) this.cb.onTutorialAdvance(4);
    });
    document.getElementById('btn-tut-done')?.addEventListener('click', () => {
      if (this.cb.onTutorialAdvance) this.cb.onTutorialAdvance(4);
    });

    const saveStatsMode = (mode) => {
      this.hudStatsMode = mode;
      try { localStorage.setItem('riftwater_stats_mode_v1', mode); } catch { /* ignore */ }
      if (this._lastHudState) this.renderHudStatsWidget(this._lastHudState);
    };
    document.getElementById('btn-hud-stats-hide')?.addEventListener('click', (e) => {
      e.stopPropagation();
      saveStatsMode('hidden');
    });
    document.getElementById('btn-hud-stats-show')?.addEventListener('click', (e) => {
      e.stopPropagation();
      saveStatsMode('compact');
    });
    document.getElementById('btn-hud-stats-expand')?.addEventListener('click', (e) => {
      e.stopPropagation();
      saveStatsMode(this.hudStatsMode === 'detailed' ? 'compact' : 'detailed');
    });

    document.getElementById('btn-lang-toggle')?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleLang();
      if (this._lastHudState) {
        this.refreshHUD(this._lastHudState);
        this.updateMainMenuLabels(this._lastHudState);
        this.renderTutorial(this._lastHudState.tutorialStep ?? 0);
      }
      if (this._lastShopState) this.renderShopAndModals(this._lastShopState);
      if (this._oddsContext) this.renderCatchOddsModal(this._oddsContext);
      if ((this._lastShopState || this._lastHudState) && this._fishermanEnvState) {
        this.renderFishermanModal(this._lastShopState || this._lastHudState, this._fishermanEnvState, false);
      }
      if (this.cb.onRefreshModals) this.cb.onRefreshModals();
    });

    document.getElementById('btn-close-spotlight')?.addEventListener('click', () => {
      this.codexSelectedId = null;
      document.getElementById('codex-spotlight')?.classList.add('hidden');
      if (this._lastShopState) this.renderShopAndModals(this._lastShopState);
    });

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
    const qaToggleBtn = document.getElementById('btn-qa-tester');
    const qaDrawer = document.getElementById('qa-tester-drawer');
    qaToggleBtn?.addEventListener('click', (e) => {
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
    const resetBtn = document.getElementById('btn-qa-reset-progress');
    let resetArmTimer = null;
    resetBtn?.addEventListener('click', () => {
      if (!resetBtn.classList.contains('armed')) {
        resetBtn.classList.add('armed');
        resetBtn.textContent = t('qa_reset_confirm');
        clearTimeout(resetArmTimer);
        resetArmTimer = setTimeout(() => {
          resetBtn.classList.remove('armed');
          resetBtn.textContent = t('qa_reset');
        }, 4000);
        return;
      }
      clearTimeout(resetArmTimer);
      resetBtn.classList.remove('armed');
      resetBtn.textContent = t('qa_reset');
      if (this.cb.onQaResetProgress) this.cb.onQaResetProgress();
    });

    document.getElementById('btn-fisherman-to-quests')?.addEventListener('click', () => {
      document.getElementById('fisherman-dialogue-view')?.classList.add('hidden');
      document.getElementById('fisherman-quests-view')?.classList.remove('hidden');
    });
    document.getElementById('btn-fisherman-back')?.addEventListener('click', () => {
      document.getElementById('fisherman-quests-view')?.classList.add('hidden');
      document.getElementById('fisherman-dialogue-view')?.classList.remove('hidden');
    });
    document.getElementById('btn-tv-ch1')?.addEventListener('click', () => {
      this.renderCabinTvChannel(1);
    });
    document.getElementById('btn-tv-ch2')?.addEventListener('click', () => {
      this.renderCabinTvChannel(2);
    });
    document.getElementById('btn-tv-radio')?.addEventListener('click', () => {
      if (this.cb.onToggleSound) {
        const muted = this.cb.onToggleSound();
        this.showToast(muted ? 'Marine Radio: Audio Muted' : 'Marine Radio: Audio On');
      }
    });
    this._oddsZone = 0;
    this._oddsContext = null;
    this._oddsTab = 'fish';
    document.querySelectorAll('[data-odds-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._oddsTab = btn.getAttribute('data-odds-tab') || 'fish';
        document.querySelectorAll('[data-odds-tab]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        document.getElementById('odds-pane-fish')?.classList.toggle('hidden', this._oddsTab !== 'fish');
        document.getElementById('odds-pane-chances')?.classList.toggle('hidden', this._oddsTab !== 'chances');
      });
    });
    document.querySelectorAll('[data-odds-zone]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._oddsZone = Number(btn.getAttribute('data-odds-zone') || 0);
        document.querySelectorAll('[data-odds-zone]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        if (this._oddsContext) this.renderCatchOddsModal(this._oddsContext);
      });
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

  openMainMenu(state = null) {
    this.closeAllModals();
    if (state) this.updateMainMenuLabels(state);
    this.mainMenuOverlay?.classList.remove('hidden');
    this.tutorialBanner?.classList.add('hidden');
  }

  closeMainMenu() {
    this.mainMenuOverlay?.classList.add('hidden');
  }

  updateMainMenuLabels(state) {
    const playBtn = document.getElementById('btn-mm-play');
    if (playBtn && state) {
      const hasProgress =
        Object.keys(state.caughtSpecies || {}).length > 0 ||
        (state.inventory || []).length > 0 ||
        (state.gold || 0) !== 50;
      playBtn.textContent = hasProgress ? t('mm_continue') : t('mm_start');
    }
  }

  renderTutorial(step = 0) {
    if (!this.tutorialBanner) return;
    const menuOpen = this.mainMenuOverlay && !this.mainMenuOverlay.classList.contains('hidden');
    if (menuOpen || step >= 4 || step < 0) {
      this.tutorialBanner.classList.add('hidden');
      return;
    }
    const cur = step + 1;
    const badgeEl = document.getElementById('tut-badge');
    const titleEl = document.getElementById('tut-title');
    const bodyEl = document.getElementById('tut-body');
    const actionsEl = document.getElementById('tut-actions');
    if (badgeEl) badgeEl.textContent = t('tut_badge', { cur });
    if (titleEl) titleEl.textContent = t(`tut_step_${cur}_title`);
    if (bodyEl) bodyEl.textContent = t(`tut_step_${cur}_body`);
    if (actionsEl) actionsEl.classList.toggle('hidden', cur < 4);
    this.tutorialBanner.classList.remove('hidden');
  }

  isAnyModalOpen() {
    return (
      (this.mainMenuOverlay && !this.mainMenuOverlay.classList.contains('hidden')) ||
      !this.modalShop.classList.contains('hidden') ||
      !this.modalWinch.classList.contains('hidden') ||
      !this.modalQuests.classList.contains('hidden') ||
      (this.modalFisherman && !this.modalFisherman.classList.contains('hidden')) ||
      (this.modalCabinAquarium && !this.modalCabinAquarium.classList.contains('hidden')) ||
      (this.modalCabinTv && !this.modalCabinTv.classList.contains('hidden')) ||
      (this.modalCatchOdds && !this.modalCatchOdds.classList.contains('hidden')) ||
      !this.modalPortal.classList.contains('hidden') ||
      (this.modalLeaderboard && !this.modalLeaderboard.classList.contains('hidden')) ||
      !this.modalGuide.classList.contains('hidden') ||
      !this.baitPopover.classList.contains('hidden')
    );
  }

  closeAllModals() {
    this.modalShop.classList.add('hidden');
    this.modalWinch.classList.add('hidden');
    this.modalQuests.classList.add('hidden');
    this.modalFisherman?.classList.add('hidden');
    this.modalCabinAquarium?.classList.add('hidden');
    this.modalCabinTv?.classList.add('hidden');
    this.modalCatchOdds?.classList.add('hidden');
    this.modalPortal.classList.add('hidden');
    this.modalLeaderboard?.classList.add('hidden');
    this.modalGuide.classList.add('hidden');
    this.baitPopover.classList.add('hidden');
  }

  activateShopTab(tabName) {
    document.querySelectorAll('.tab-btn[data-tab]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-tab') === tabName);
    });
    document.querySelectorAll('.tab-pane').forEach((p) => {
      p.classList.toggle('active', p.id === `pane-${tabName}`);
    });
  }

  openLeaderboardModal(state) {
    this.closeAllModals();
    this.renderLeaderboardModal(state);
    this.modalLeaderboard?.classList.remove('hidden');
  }

  async renderLeaderboardModal(state) {
    if (!this.modalLeaderboard || !state) return;
    const playerName = (state.playerName || t('lb_default_nick')).trim() || t('lb_default_nick');
    const nameInput = document.getElementById('lb-player-name-input');
    if (nameInput && document.activeElement !== nameInput) {
      nameInput.value = playerName;
    }

    const totalGold = Math.max(state.gold || 0, state.totalGoldEarned || 0);
    const speciesCount = Object.keys(state.caughtSpecies || {}).length;

    // Seeded harbor & Pikabu community rivals (replaced/merged seamlessly if window.RIFTWATER_LEADERBOARD_API is configured!)
    let entries = [
      { name: 'Капитан_Краб',   gold: 540000, species: 132, isMe: false },
      { name: 'Щукарь_49.5',    gold: 215000, species: 108, isMe: false },
      { name: 'Старый_Барнаби', gold: 98500,  species: 84,  isMe: false },
      { name: 'Рыбак_с_Пикабу', gold: 42000,  species: 62,  isMe: false },
      { name: 'Сом_Глубинный',  gold: 18500,  species: 41,  isMe: false },
      { name: 'Карась_Мастер',  gold: 6400,   species: 24,  isMe: false },
      { name: 'Ёрш_Новичок',    gold: 1200,   species: 9,   isMe: false },
    ];

    const apiUrl = typeof window !== 'undefined' ? window.RIFTWATER_LEADERBOARD_API : null;
    if (apiUrl) {
      try {
        const res = await fetch(apiUrl, { method: 'GET' });
        if (res.ok) {
          const remote = await res.json();
          if (Array.isArray(remote?.entries) && remote.entries.length > 0) {
            entries = remote.entries.map((r) => ({
              name: String(r.name || 'Angler').slice(0, 20),
              gold: Number(r.gold) || 0,
              species: Number(r.species) || 0,
              isMe: false,
            }));
          }
        }
      } catch {
        // Silently keep local leaderboard fallback when offline
      }
    }

    entries = entries.filter((e) => e.name.toLowerCase() !== playerName.toLowerCase());
    entries.push({
      name: playerName,
      gold: totalGold,
      species: speciesCount,
      isMe: true,
    });
    entries.sort((a, b) => b.gold - a.gold);

    const myRank = entries.findIndex((e) => e.isMe) + 1;
    const summaryEl = document.getElementById('lb-my-summary');
    if (summaryEl) {
      summaryEl.textContent = t('lb_my_summary', {
        rank: myRank,
        gold: totalGold.toLocaleString(),
      });
    }

    const wrap = document.getElementById('lb-table-wrap');
    if (wrap) {
      wrap.innerHTML = `
        <div class="lb-row is-head">
          <span class="lb-rank">#</span>
          <span>${t('lb_col_angler')}</span>
          <span class="lb-gold">${t('lb_col_gold')}</span>
          <span class="lb-species">${t('lb_col_species')}</span>
        </div>
      `;
      entries.slice(0, 12).forEach((row, idx) => {
        const rank = idx + 1;
        const div = document.createElement('div');
        div.className = `lb-row${row.isMe ? ' is-me' : ''}`;
        const rankCls = rank === 1 ? 'top-1' : rank === 2 ? 'top-2' : rank === 3 ? 'top-3' : '';
        div.innerHTML = `
          <span class="lb-rank ${rankCls}">#${rank}</span>
          <span>${row.name}${row.isMe ? ` (${t('lb_you')})` : ''}</span>
          <span class="lb-gold">${row.gold.toLocaleString()} ${t('unit_gold')}</span>
          <span class="lb-species">${row.species}</span>
        `;
        wrap.appendChild(div);
      });
    }
  }

  safeRefreshModals() {
    try {
      this.cb.onRefreshModals();
    } catch (err) {
      console.error('Modal refresh error:', err);
    }
  }

  openShop(tab = 'sell') {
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

  openCatchOddsModal(ctx) {
    this.closeAllModals();
    this._oddsContext = ctx;
    this._oddsBiomeId = ctx?.state?.currentBiomeId || 'peninsula';
    this.renderCatchOddsModal(ctx);
    this.modalCatchOdds?.classList.remove('hidden');
  }

  renderCatchOddsModal(ctx) {
    const metaEl = document.getElementById('odds-meta-strip');
    const listEl = document.getElementById('odds-list');
    const biomeTabsEl = document.getElementById('odds-biome-tabs');
    const fishGridEl = document.getElementById('odds-biome-fish');
    const fishHeadEl = document.getElementById('odds-fish-head');
    if (!metaEl || !listEl || !ctx?.lake) return;

    const { state, envState, lake, trophyBuffs } = ctx;
    const selectedBiomeId = this._oddsBiomeId || state.currentBiomeId || 'peninsula';
    const selectedBiome = BIOMES.find((b) => b.id === selectedBiomeId) || BIOMES[0];

    // 0. Render All 6 Biome Selector Tabs
    if (biomeTabsEl) {
      biomeTabsEl.innerHTML = '';
      BIOMES.forEach((b) => {
        const unlocked = this.cb.isBiomeUnlocked ? this.cb.isBiomeUnlocked(b) : b.index === 0;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `odds-biome-btn ${b.id === selectedBiomeId ? 'active' : ''} ${!unlocked ? 'is-locked' : ''}`.trim();
        btn.innerHTML = `<span class="odds-biome-dot" style="background:${b.swatch}"></span><span>${tBiome(b).name}</span>`;
        btn.addEventListener('click', () => {
          this._oddsBiomeId = b.id;
          this.renderCatchOddsModal(ctx);
        });
        biomeTabsEl.appendChild(btn);
      });
    }

    const isNight = envState?.phaseName === 'night';
    const isRaining = Boolean(envState?.isRaining);
    const res = lake.computeCatchOdds({
      depthZone: this._oddsZone || 0,
      upgrades: state.upgrades || {},
      selectedBaitId: state.selectedBaitId || 'worm',
      trophyBuffs: trophyBuffs || {},
      isNight,
      isRaining,
    });

    const reelLvl = state.upgrades?.reelStrength || 1;
    const baitLvl = state.upgrades?.baitPotency || 1;
    metaEl.innerHTML = `
      <span>${tBiome(selectedBiome).name} (${t('odds_biome_mult', { m: (selectedBiome.goldMult || 1).toFixed(2) })})</span>
      <span>•</span>
      <span>${t('odds_luck', { v: res.luckMultiplier.toFixed(2) })}</span>
      <span>•</span>
      <span>${tWeather(envState?.weatherLabel || 'Sunny')}</span>
    `;

    listEl.innerHTML = '';
    res.breakdown.forEach((row) => {
      const div = document.createElement('div');
      div.className = `odds-row${row.locked ? ' is-locked' : ''}`;
      const barW = row.locked ? 0 : Math.max(1.5, Math.min(100, row.pct));
      const pctStr = row.locked
        ? '0%'
        : row.pct >= 10
        ? `${row.pct.toFixed(1)}%`
        : row.pct >= 0.1
        ? `${row.pct.toFixed(2)}%`
        : row.pct >= 0.001
        ? `${row.pct.toFixed(3)}%`
        : row.pct >= 0.0001
        ? `${row.pct.toFixed(4)}%`
        : `<0.0001%`;
      div.innerHTML = `
        <span class="odds-tier-pill">
          <span class="odds-tier-dot" style="background:${row.tier.color}"></span>
          <span>${tRarity(row.tier.id, row.tier.name).toUpperCase()}</span>
        </span>
        <div class="odds-bar-track">
          <div class="odds-bar-fill" style="width:${barW}%;background:${row.tier.color}"></div>
        </div>
        <span class="odds-pct-val">${pctStr}</span>
      `;
      listEl.appendChild(div);
    });

    // Render Exclusive Native Fish of Selected Biome with exact Depth & Weather hints!
    if (fishGridEl) {
      const nativeFish = (this.catalog?.lootCatalog || [])
        .filter((it) => it.category === 'fish' && it.biomeId === selectedBiomeId)
        .sort((a, b) => (a.rarityIndex - b.rarityIndex) || a.name.localeCompare(b.name));
      if (fishHeadEl) {
        fishHeadEl.textContent = `${t('odds_biome_fish_head', { c: nativeFish.length })} · ${t('odds_biome_mult', { m: (selectedBiome.goldMult || 1).toFixed(2) })}`;
      }
      fishGridEl.innerHTML = '';
      const caughtMap = state.caughtSpecies || {};
      nativeFish.forEach((f) => {
        const discovered = Boolean(caughtMap[f.id]);
        const tier = RARITY_TIERS[f.rarityIndex ?? 1] || RARITY_TIERS[1];
        const depthHint = this.getSpeciesHabitatHint(f, false);
        const card = document.createElement('div');
        card.className = `odds-fish-card ${discovered ? 'is-caught' : 'is-unknown'}`;
        card.innerHTML = `
          <div class="odds-fish-thumb">
            ${f.sprite?.dataUrl ? `<img src="${f.sprite.dataUrl}" alt="${tItemName(f.name)}" />` : ''}
          </div>
          <div class="odds-fish-meta">
            <div class="odds-fish-name">${tItemName(f.name)}</div>
            <div class="odds-fish-sub">
              <span class="odds-fish-tier" style="color:${tier.color}">${tRarity(tier.id, tier.name)}</span>
              <span>· ${depthHint}</span>
            </div>
          </div>
        `;
        fishGridEl.appendChild(card);
      });
    }
  }

  openCabinAquariumModal(state) {
    this.closeAllModals();
    this.renderCabinAquariumModal(state);
    this.modalCabinAquarium?.classList.remove('hidden');
  }

  renderCabinAquariumModal(state) {
    const bar = document.getElementById('aquarium-slots-bar');
    const grid = document.getElementById('aquarium-fish-grid');
    if (!bar || !grid || !state) return;

    const tankIds = Array.isArray(state.aquariumFish) ? state.aquariumFish : [];
    bar.innerHTML = `<span>${t('aq_bar_left', { c: tankIds.length })}</span><span>${t('aq_bar_right')}</span>`;

    const pool = (this.catalog?.lootCatalog || []).filter((it) => it.category === 'fish');
    const discovered = pool.filter((f) => Boolean(state.caughtSpecies?.[f.id]));
    const displayList = discovered.length > 0 ? discovered : pool.slice(0, 6);

    grid.innerHTML = '';
    displayList.forEach((f) => {
      const inTank = tankIds.includes(f.id);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `aq-fish-card${inTank ? ' in-tank' : ''}`;
      card.innerHTML = `
        <img src="${f.sprite?.dataUrl || ''}" alt="${tItemName(f.name)}" />
        <span class="aq-fish-name">${tItemName(f.name)}</span>
        <span class="aq-fish-badge">${inTank ? t('aq_in_tank') : t('aq_place')}</span>
      `;
      card.addEventListener('click', () => {
        if (this.cb.onToggleAquariumFish) this.cb.onToggleAquariumFish(f.id);
      });
      grid.appendChild(card);
    });
  }

  openCabinTvModal(envState) {
    this.closeAllModals();
    this._fishermanEnvState = envState || this._fishermanEnvState;
    this.renderCabinTvChannel(1);
    this.modalCabinTv?.classList.remove('hidden');
  }

  renderCabinTvChannel(ch) {
    const tag = document.getElementById('tv-channel-tag');
    const txt = document.getElementById('tv-broadcast-text');
    if (!tag || !txt) return;
    const env = this._fishermanEnvState || { weatherLabel: 'Sunny', dayNum: 1, clockStr: '09:30 AM' };
    if (ch === 1) {
      tag.textContent = t('tv_ch1_tag', { d: env.dayNum || 1 });
      txt.textContent = t('tv_ch1_text', { w: tWeather(env.weatherLabel), t: env.clockStr });
    } else {
      const pool = (this.catalog?.lootCatalog || []).filter((it) => it.category === 'fish' && it.rarityIndex >= 2 && it.rarityIndex <= 6);
      const pick = pool.length > 0 ? pool[((env.dayNum || 1) * 11) % pool.length] : null;
      tag.textContent = t('tv_ch2_tag');
      txt.textContent = pick
        ? t('tv_ch2_text', { name: tItemName(pick.name), tier: tRarity(pick.rarityId, pick.rarityName) })
        : t('tv_ch2_fallback');
    }
  }

  openQuestsModal() {
    this.closeAllModals();
    this.safeRefreshModals();
    this.modalQuests.classList.remove('hidden');
  }

  openFishermanModal(state, envState, startOnQuests = false) {
    this.closeAllModals();
    this._fishermanEnvState = envState || this._fishermanEnvState;
    this.renderFishermanModal(state, this._fishermanEnvState, false);
    const dlg = document.getElementById('fisherman-dialogue-view');
    const qv = document.getElementById('fisherman-quests-view');
    if (startOnQuests) {
      dlg?.classList.add('hidden');
      qv?.classList.remove('hidden');
    } else {
      qv?.classList.add('hidden');
      dlg?.classList.remove('hidden');
    }
    this.modalFisherman?.classList.remove('hidden');
  }

  renderFishermanModal(state, envState, celebrateTurnIn = false, giftedRod = null) {
    if (!this.modalFisherman || !state) return;
    const env = envState || this._fishermanEnvState || { weatherLabel: 'Sunny', dayNum: 1, phaseName: 'day', isRaining: false };
    const weather = String(env.weatherLabel || 'Sunny');
    const wl = weather.toLowerCase();
    const dayNum = env.dayNum || 1;

    let speech = t('speech_sunny');
    let tipTitle = t('tip_sunny');
    let targetTiers = [1, 2, 3];

    if (wl.includes('night rain')) {
      speech = t('speech_night_rain');
      tipTitle = t('tip_night_rain');
      targetTiers = [3, 4, 6, 7];
    } else if (wl.includes('rain')) {
      speech = t('speech_rain');
      tipTitle = t('tip_rain');
      targetTiers = [2, 3, 4];
    } else if (wl.includes('night')) {
      speech = t('speech_night');
      tipTitle = t('tip_night');
      targetTiers = [3, 4, 6];
    } else if (wl.includes('sunset')) {
      speech = t('speech_sunset');
      tipTitle = t('tip_sunset');
      targetTiers = [2, 3, 4];
    } else if (wl.includes('dawn')) {
      speech = t('speech_dawn');
      tipTitle = t('tip_dawn');
      targetTiers = [1, 2, 3];
    }

    if (giftedRod) {
      speech = t('speech_npc_rod_gift', { n: tRod(giftedRod).name });
    } else if (celebrateTurnIn) {
      speech = t('speech_turnin');
    }

    const portraitEl = document.getElementById('fisherman-portrait-img');
    if (portraitEl) {
      portraitEl.src = celebrateTurnIn ? './assets/extra/npc_hold_fish.png' : './assets/extra/npc_idle_1.png';
    }
    const pillEl = document.getElementById('fisherman-weather-pill');
    if (pillEl) pillEl.textContent = `${tWeather(weather).toUpperCase()} · ${t('day_n', { n: dayNum }).toUpperCase()}`;
    const speechEl = document.getElementById('fisherman-speech-text');
    if (speechEl) speechEl.textContent = speech;
    const tipTitleEl = document.getElementById('fisherman-tip-title');
    if (tipTitleEl) tipTitleEl.textContent = tipTitle;

    // Pick 3 deterministic-per-weather/day recommended fish species from the live catalog
    const tipWrap = document.getElementById('fisherman-tip-fish');
    if (tipWrap) {
      tipWrap.innerHTML = '';
      const pool = (this.catalog?.lootCatalog || []).filter(
        (it) => it.category === 'fish' && targetTiers.includes(it.rarityIndex)
      );
      const picks = [];
      if (pool.length > 0) {
        const seed = (dayNum * 7 + weather.length * 13) % pool.length;
        const step = Math.max(1, Math.floor(pool.length / 3));
        for (let i = 0; i < Math.min(3, pool.length); i++) {
          picks.push(pool[(seed + i * step) % pool.length]);
        }
      }
      picks.forEach((f) => {
        const card = document.createElement('div');
        card.className = 'fisherman-tip-card';
        const rCol = f.rarityColor || RARITY_TIERS[f.rarityIndex]?.color || '#6ba6be';
        card.innerHTML = `
          <img src="${f.sprite?.dataUrl || ''}" alt="${tItemName(f.name)}" />
          <div class="fisherman-tip-meta">
            <span class="fisherman-tip-name">${tItemName(f.name)}</span>
            <span class="fisherman-tip-tier" style="color:${rCol}">${tRarity(f.rarityId, f.rarityName || 'FISH').toUpperCase()}</span>
          </div>
        `;
        tipWrap.appendChild(card);
      });
    }

    // Update "View Quests" CTA with ready count
    const quests = state.activeQuests || [];
    const readyCount = quests.filter((q) => q.accepted && q.progress >= q.target).length;
    const nextBtn = document.getElementById('btn-fisherman-to-quests');
    if (nextBtn) {
      nextBtn.textContent =
        readyCount > 0
          ? `${t('npc_to_quests')} (${readyCount})`
          : t('npc_to_quests');
    }

    // Render Step 2: Fisherman Quests (Accept / In Progress / Turn In)
    const listEl = document.getElementById('fisherman-quests-list');
    if (listEl) {
      listEl.innerHTML = '';
      quests.forEach((q) => {
        const qt = tQuest(q);
        const isAccepted = Boolean(q.accepted);
        const isReady = isAccepted && q.progress >= q.target;
        const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
        const card = document.createElement('div');
        card.className = `fq-card${isReady ? ' is-ready' : isAccepted ? ' is-accepted' : ''}`;

        const badgeHtml = isReady
          ? `<span class="fq-status-badge ready">${t('npc_ready_badge')}</span>`
          : isAccepted
          ? `<span class="fq-status-badge active">${t('npc_active_badge')}</span>`
          : `<span class="fq-status-badge new">${t('npc_new_badge')}</span>`;

        const rewardParts = [`+${q.rewardGold} ${t('unit_gold')}`];

        card.innerHTML = `
          <div class="fq-info">
            <div class="fq-head">
              <span class="fq-title">${qt.title}</span>
              ${badgeHtml}
            </div>
            <div class="fq-desc">${qt.desc}</div>
            <div class="fq-meta-row"><span>${rewardParts.join(' · ')}</span></div>
            ${
              isAccepted
                ? `<div class="fq-prog-wrap">
                     <div class="fq-prog-track"><div class="fq-prog-fill" style="width:${pct}%"></div></div>
                     <span class="fq-prog-txt">${q.progress}/${q.target}</span>
                   </div>`
                : ''
            }
          </div>
          <div class="fq-action"></div>
        `;

        const actionSlot = card.querySelector('.fq-action');
        if (!isAccepted) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'pixel-btn green';
          btn.textContent = t('npc_accept');
          btn.addEventListener('click', () => {
            if (this.cb.onAcceptQuest) this.cb.onAcceptQuest(q.id);
          });
          actionSlot.appendChild(btn);
        } else if (isReady) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'pixel-btn green';
          btn.textContent = t('npc_turnin');
          btn.addEventListener('click', () => {
            if (this.cb.onClaimQuest) this.cb.onClaimQuest(q.id);
          });
          actionSlot.appendChild(btn);
        } else {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'pixel-btn';
          btn.disabled = true;
          btn.textContent = `${q.progress}/${q.target}`;
          actionSlot.appendChild(btn);
        }

        listEl.appendChild(card);
      });
    }
  }

  renderHudQuestTracker(state) {
    if (!this.elQuestTrackerList || !state) return;
    const allQuests = state.activeQuests || [];
    const accepted = allQuests.filter((q) => q.accepted);
    if (this.elQuestTrackerCount) {
      this.elQuestTrackerCount.textContent = `${accepted.length}/${allQuests.length}`;
    }

    this.elQuestTrackerList.innerHTML = '';
    if (accepted.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'hqt-empty';
      empty.textContent = t('hqt_empty');
      this.elQuestTrackerList.appendChild(empty);
      return;
    }

    accepted.forEach((q) => {
      const qt = tQuest(q);
      const isReady = q.progress >= q.target;
      const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
      const row = document.createElement('div');
      row.className = `hqt-item${isReady ? ' is-ready' : ''}`;
      row.innerHTML = `
        <div class="hqt-item-top">
          <span class="hqt-item-name">${qt.title}</span>
          <span class="hqt-item-prog">${q.progress}/${q.target}</span>
        </div>
        <div class="hqt-item-desc">${qt.desc}</div>
        <div class="hqt-bar"><div class="hqt-bar-fill" style="width:${pct}%"></div></div>
        ${isReady ? `<div class="hqt-return-tag">✓ ${t('hqt_ready')}</div>` : ''}
      `;
      this.elQuestTrackerList.appendChild(row);
    });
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
    if (!el || rarityIndex < 3 || rarityIndex === 5) return;
    el.classList.remove('hidden', 'flash-mid', 'flash-boss');
    void el.offsetWidth; // restart stepped CSS animation cleanly
    el.classList.add(rarityIndex >= 6 ? 'flash-boss' : 'flash-mid');
    setTimeout(() => el.classList.add('hidden'), 500);
  }

  showCatchBanner(item) {
    this.elCatchImg.src = item.sprite.dataUrl;
    this.elCatchSize.textContent = tSizeShort(item.sizeShort);
    const starStr = item.stars > 0 ? ' ' + '★'.repeat(Math.min(5, item.stars)) : '';
    this.elCatchStars.textContent = `${tRarity(item.rarityId, item.rarityName).toUpperCase()}${starStr}`;
    this.elCatchStars.style.color = '';
    this.elCatchName.textContent = tItemName(item.name);
    this.elCatchWeight.textContent = `${item.weightKg} ${t('unit_kg')}`;
    this.elCatchGold.textContent =
      item.artifactRole === 'map' ? t('catch_map') :
      `+${item.goldValue} ${t('unit_gold')}`;

    const rIdx = item.rarityIndex || 0;
    const tierClass =
      rIdx >= 14 ? 'tier-singularity' :
      rIdx === 13 ? 'tier-paradox' :
      rIdx === 12 ? 'tier-eldritch' :
      rIdx === 11 ? 'tier-chrono' :
      rIdx === 10 ? 'tier-celestial' :
      rIdx >= 7 ? 'tier-mythic' :
      rIdx === 6 ? 'tier-legendary' :
      rIdx === 5 ? 'tier-uncommon' :
      rIdx === 4 ? 'tier-epic' :
      rIdx === 3 ? 'tier-rare' :
      rIdx === 2 ? 'tier-uncommon' :
      'tier-common';

    const marqueeTitle =
      rIdx >= 14 ? t('marquee_singularity') :
      rIdx === 13 ? t('marquee_paradox') :
      rIdx === 12 ? t('marquee_eldritch') :
      rIdx === 11 ? t('marquee_chrono') :
      rIdx === 10 ? t('marquee_celestial') :
      rIdx >= 7 ? t('marquee_mythic') :
      rIdx === 6 ? t('marquee_legendary') :
      rIdx === 5 ? t('marquee_coastal') :
      rIdx === 4 ? t('marquee_epic') :
      rIdx === 3 ? t('marquee_rare') :
      rIdx === 2 ? t('marquee_uncommon') :
      t('marquee_common');

    const editionClass =
      rIdx >= 12 ? 'edition-negative' :
      rIdx >= 10 ? 'edition-polychrome' :
      rIdx >= 7 ? 'edition-negative' :
      rIdx === 6 ? 'edition-polychrome' :
      rIdx === 4 ? 'edition-holo' :
      rIdx === 3 ? 'edition-foil' :
      '';

    const editionLabel =
      rIdx >= 14 ? t('ed_singularity') :
      rIdx === 13 ? t('ed_paradox') :
      rIdx === 12 ? t('ed_eldritch') :
      rIdx >= 10 ? t('ed_polychrome') :
      rIdx >= 7 ? t('ed_negative') :
      rIdx === 6 ? t('ed_polychrome') :
      rIdx === 4 ? t('ed_holo') :
      rIdx === 3 ? t('ed_foil') :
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

    const isRareGlow = rIdx >= 3 && rIdx !== 5;
    const elCatchFx = document.getElementById('catch-fx-particles');
    if (elCatchFx) {
      elCatchFx.innerHTML = '';
      if (isRareGlow) {
        const count = rIdx >= 10 ? 12 : rIdx >= 6 ? 10 : rIdx === 4 ? 8 : 6;
        for (let i = 0; i < count; i++) {
          const sp = document.createElement('span');
          const isStar = i % 2 === 0;
          sp.className = `fx-pixel-mote ${isStar ? 'is-star' : 'is-dot'}`;
          const angle = (Math.PI * 2 * i) / count + (i % 3) * 0.22;
          const dist = 24 + (i % 3) * 11;
          sp.style.setProperty('--mx', `${Math.round(Math.cos(angle) * dist)}px`);
          sp.style.setProperty('--my', `${Math.round(Math.sin(angle) * dist * 0.85)}px`);
          sp.style.animationDelay = `${(i * 0.13).toFixed(2)}s`;
          elCatchFx.appendChild(sp);
        }
      }
    }

    this.elCatchCard.className = `catch-retro-shell ${tierClass} ${editionClass} ${isRareGlow ? 'has-rare-glow' : ''}`.trim();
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
    const tackleIds = ['worm', 'grub', 'spinner', 'deep_lure', 'star_bait'];
    const tId = tackleIds[Math.min(tackleIds.length - 1, Math.max(0, baitIndex || 0))];
    if (this.catalog?.tackle?.[tId]?.dataUrl) {
      return this.catalog.tackle[tId].dataUrl;
    }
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
    if (this.elDay) this.elDay.textContent = t('day_n', { n: dayNum });
    if (this.elClock) this.elClock.textContent = clockStr;
    if (this.elWeather) this.elWeather.textContent = tWeather(weatherLabel);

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

    const equippedRod = UNIQUE_RODS.find((r) => r.id === state.equippedRodId) || UNIQUE_RODS[0];
    const equippedReel = CRAFTABLE_REELS.find((r) => r.id === state.equippedReelId) || CRAFTABLE_REELS[0];
    const equippedLine = CRAFTABLE_LINES.find((l) => l.id === state.equippedLineId) || CRAFTABLE_LINES[0];
    const equippedBait = CRAFTABLE_BAITS.find((b) => b.id === state.selectedBaitId) || CRAFTABLE_BAITS[0];
    const eqRodSpr = this.catalog.rods?.[equippedRod?.id];
    const hotbarRodUrl = eqRodSpr?.dataUrl || rodUrl;
    const eqRodName = tRod(equippedRod).name;
    const eqBaitName = tGear(equippedBait).name;
    const eqReelName = tGear(equippedReel).name;
    const eqLineName = tGear(equippedLine).name;

    const slots = [
      {
        title: `${t('gear_slot_rod')}: ${eqRodName}`,
        icon: hotbarRodUrl,
        badge: '',
      },
      {
        title: `${t('gear_slot_bait')}: ${eqBaitName}`,
        icon: this.getBaitIconUrl(equippedBait.baitIndex ?? 0),
        badge: `T${equippedBait.tier}`,
      },
      {
        title: `${t('gear_slot_reel')}: ${eqReelName} • ${t('gear_slot_line')}: ${eqLineName}`,
        icon: this.getGearIconUrl('reel', equippedReel) || hookUrl,
        badge: `T${equippedReel.tier}/T${equippedLine.tier}`,
      },
    ];

    for (let i = 0; i < 5; i++) {
      const g = grouped[i];
      if (g) {
        const rIdx = g.item.rarityIndex || 0;
        const rColor = g.item.rarityColor || RARITY_TIERS[rIdx]?.color || '#6ba6be';
        slots.push({
          title: `${g.item.name} (${g.item.rarityName}, ${g.item.goldValue}G) — Sell at Loot Chest or Cabin`,
          icon: g.item.sprite?.dataUrl || '',
          badge: g.count > 1 ? `${g.count}` : '',
          isItem: true,
          rarityIndex: rIdx,
          rarityColor: rColor,
        });
      } else {
        slots.push({ title: `Inventory Slot ${i + 4} (Empty)`, icon: '', badge: '', rarityIndex: 0 });
      }
    }

    this.elHotbar.innerHTML = '';
    slots.forEach((sl, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isRareSlot = sl.isItem && sl.rarityIndex >= 3 && sl.rarityIndex !== 5;
      const isLegendSlot = sl.isItem && sl.rarityIndex >= 6;
      btn.className = `hotbar-slot ${this.activeHotbarSlot === idx ? 'selected' : ''} ${isRareSlot ? 'slot-rare-glow' : ''} ${isLegendSlot ? 'slot-legend-glow' : ''}`.trim();
      if (isRareSlot && sl.rarityColor) {
        btn.style.setProperty('--slot-accent', sl.rarityColor);
      }
      btn.title = sl.title;
      btn.innerHTML = `
        <span class="hotbar-key">${idx + 1}</span>
        ${isRareSlot ? '<span class="slot-sparkle-glint" aria-hidden="true"></span>' : ''}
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
    if (!this.catalog?.loaded || !state) return;
    this._lastHudState = state;
    const s3 = this.catalog.sheet3;

    if (this.elGold) this.elGold.textContent = state.gold.toLocaleString();
    const coinSpr = state.gold >= 500 ? s3.ui.coin10 : state.gold >= 150 ? s3.ui.coin5 : s3.ui.coin1;
    if (coinSpr && this.elCoinIcon) this.elCoinIcon.src = coinSpr.dataUrl;

    if (this.elKeysCount) this.elKeysCount.textContent = `${state.keys || 0}`;
    if (this.elScrapCount) this.elScrapCount.textContent = `${state.scrap || 0}`;

    const biome = BIOMES.find((b) => b.id === state.currentBiomeId) || BIOMES[0];
    if (this.elBiomeName) this.elBiomeName.textContent = tBiome(biome).name;
    if (this.elBiomeDot) this.elBiomeDot.style.background = biome.swatch;

    const totalLevels =
      state.upgrades.reelStrength +
      state.upgrades.castRange +
      state.upgrades.baitPotency +
      state.upgrades.autoEfficiency;
    const halfHeartsTotal = Math.min(16, 6 + Math.floor((totalLevels - 4) * 0.6));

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

    this.renderHudQuestTracker(state);
    this.renderHudStatsWidget(state);
    this.renderHotbar(state);
  }

  renderHudStatsWidget(state) {
    const showBtn = document.getElementById('btn-hud-stats-show');
    const panel = document.getElementById('hud-stats-panel');
    const compactEl = document.getElementById('hud-stats-compact');
    const detailEl = document.getElementById('hud-stats-detail');
    const expandBtn = document.getElementById('btn-hud-stats-expand');
    if (!panel || !compactEl || !detailEl || !this.cb.getTrophyBuffs) return;

    const mode = this.hudStatsMode || 'compact';
    const isHidden = mode === 'hidden';
    const isDetailed = mode === 'detailed';

    showBtn?.classList.toggle('hidden', !isHidden);
    panel.classList.toggle('hidden', isHidden);
    panel.classList.toggle('is-detailed', isDetailed);
    compactEl.classList.toggle('hidden', isDetailed);
    detailEl.classList.toggle('hidden', !isDetailed);
    if (expandBtn) expandBtn.textContent = isDetailed ? t('hud_stats_less') : t('hud_stats_more');
    if (isHidden) return;

    const buffs = this.cb.getTrophyBuffs() || {};
    const rod = UNIQUE_RODS.find((r) => r.id === state.equippedRodId) || UNIQUE_RODS[0];
    const reel = CRAFTABLE_REELS.find((r) => r.id === state.equippedReelId) || CRAFTABLE_REELS[0];
    const line = CRAFTABLE_LINES.find((l) => l.id === state.equippedLineId) || CRAFTABLE_LINES[0];
    const bait = CRAFTABLE_BAITS.find((b) => b.id === state.selectedBaitId) || CRAFTABLE_BAITS[0];

    const castM = ((6.5 + (buffs.castFlatBonus || 0)) * (1 + (buffs.castBonus || 0))).toFixed(1);
    const biteMult = 1 + (buffs.biteSpeed || 0);
    const minWait = (4.5 / biteMult).toFixed(1);
    const maxWait = (7.0 / biteMult).toFixed(1);
    const luckMult = (1 + (buffs.luckBonus || 0)).toFixed(2);
    const zonePct = Math.round((buffs.safeZone || 0) * 100);
    const pullPct = Math.round((buffs.reelPower || 0) * 100);
    const valPct = Math.round((buffs.goldMult || 0) * 100);
    const strPct = Math.round((buffs.lineStrength || 0) * 100);

    compactEl.innerHTML = `
      <div class="hsw-row"><span class="hsw-lbl">${t('stat_cast')}</span><span class="hsw-val">${castM} ${t('unit_m')}</span></div>
      <div class="hsw-row"><span class="hsw-lbl">${t('stat_bite')}</span><span class="hsw-val">${minWait}–${maxWait}${t('unit_sec')}</span></div>
      <div class="hsw-row"><span class="hsw-lbl">${t('stat_luck')}</span><span class="hsw-val">×${luckMult}</span></div>
      <div class="hsw-row"><span class="hsw-lbl">${t('stat_control')}</span><span class="hsw-val">+${zonePct}% / +${pullPct}%</span></div>
      <div class="hsw-row"><span class="hsw-lbl">${t('stat_value')}</span><span class="hsw-val">+${valPct}% / +${strPct}%</span></div>
    `;

    if (isDetailed) {
      const castParts = [`${t('hud_stats_base')}: 6.5${t('unit_m')}`];
      if (line?.bonuses?.castBonus) castParts.push(`${tGear(line).name}: +${line.bonuses.castBonus.toFixed(1)}${t('unit_m')}`);
      if (rod?.bonuses?.castBonus) castParts.push(`${tRod(rod).name}: +${rod.bonuses.castBonus.toFixed(1)}${t('unit_m')}`);

      const biteParts = [`${t('hud_stats_base')}: 4.5–7.0${t('unit_sec')}`];
      if (bait?.bonuses?.biteSpeed) biteParts.push(`${tGear(bait).name}: +${Math.round(bait.bonuses.biteSpeed * 100)}%`);
      if (rod?.bonuses?.biteSpeed) biteParts.push(`${tRod(rod).name}: +${Math.round(rod.bonuses.biteSpeed * 100)}%`);

      const luckParts = [`${t('hud_stats_base')}: ×1.00`];
      if (bait?.bonuses?.luckBonus) luckParts.push(`${tGear(bait).name}: +${Math.round(bait.bonuses.luckBonus * 100)}%`);
      if (rod?.bonuses?.luckBonus) luckParts.push(`${tRod(rod).name}: +${Math.round(rod.bonuses.luckBonus * 100)}%`);

      const ctrlParts = [];
      if (reel?.bonuses?.safeZone || reel?.bonuses?.reelPower) {
        ctrlParts.push(`${tGear(reel).name}: +${Math.round((reel.bonuses.safeZone || 0) * 100)}% / +${Math.round((reel.bonuses.reelPower || 0) * 100)}%`);
      }
      if (rod?.bonuses?.safeZone) ctrlParts.push(`${tRod(rod).name}: +${Math.round(rod.bonuses.safeZone * 100)}%`);
      if (ctrlParts.length === 0) ctrlParts.push(`${t('hud_stats_base')}: +0%`);

      const valParts = [];
      if (rod?.bonuses?.goldMult) valParts.push(`${tRod(rod).name}: +${Math.round(rod.bonuses.goldMult * 100)}%`);
      if (line?.bonuses?.lineStrength) valParts.push(`${tGear(line).name}: +${Math.round(line.bonuses.lineStrength * 100)}%`);
      if (valParts.length === 0) valParts.push(`${t('hud_stats_base')}: +0%`);

      const mergedSpecials = {};
      ['fishSlow', 'artifactBonus', 'giantBonus', 'rainLuck', 'nightLuck', 'rarityBoost'].forEach((k) => {
        if (buffs[k]) mergedSpecials[k] = buffs[k];
      });
      const specList = Object.keys(mergedSpecials).length > 0
        ? tRodBonuses(mergedSpecials).join(' • ')
        : t('hud_stats_none');

      detailEl.innerHTML = `
        <div class="hsw-detail-block">
          <div class="hsw-detail-top"><span>${t('stat_cast')}</span><span>${castM} ${t('unit_m')}</span></div>
          <div class="hsw-detail-src">${castParts.join(' · ')}</div>
        </div>
        <div class="hsw-detail-block">
          <div class="hsw-detail-top"><span>${t('stat_bite')}</span><span>${minWait}–${maxWait}${t('unit_sec')}</span></div>
          <div class="hsw-detail-src">${biteParts.join(' · ')}</div>
        </div>
        <div class="hsw-detail-block">
          <div class="hsw-detail-top"><span>${t('stat_luck')}</span><span>×${luckMult}</span></div>
          <div class="hsw-detail-src">${luckParts.join(' · ')}</div>
        </div>
        <div class="hsw-detail-block">
          <div class="hsw-detail-top"><span>${t('stat_control')}</span><span>+${zonePct}% / +${pullPct}%</span></div>
          <div class="hsw-detail-src">${ctrlParts.join(' · ')}</div>
        </div>
        <div class="hsw-detail-block">
          <div class="hsw-detail-top"><span>${t('stat_value')}</span><span>+${valPct}% / +${strPct}%</span></div>
          <div class="hsw-detail-src">${valParts.join(' · ')}</div>
        </div>
        <div class="hsw-detail-block">
          <div class="hsw-detail-top"><span>${t('hud_stats_specials')}</span></div>
          <div class="hsw-detail-src">${specList}</div>
        </div>
      `;
    }
  }

  renderHarborScale(item, pool) {
    const imgEl = document.getElementById('scale-fish-img');
    const emptyEl = document.getElementById('scale-empty-icon');
    const weightEl = document.getElementById('scale-weight-readout');
    const tierEl = document.getElementById('scale-tier-badge');
    const sizeEl = document.getElementById('scale-size-badge');
    const nameEl = document.getElementById('scale-fish-name');
    const subEl = document.getElementById('scale-fish-sub');
    const priceEl = document.getElementById('scale-price-value');
    const lockBtn = document.getElementById('btn-scale-lock');
    const sellBtn = document.getElementById('btn-scale-sell');
    if (!imgEl || !weightEl || !tierEl || !nameEl || !priceEl) return;

    const dialRing = document.getElementById('scale-dial-ring');
    const scaleFx = document.getElementById('scale-fx-particles');

    if (!item) {
      if (dialRing) dialRing.className = 'scale-dial-ring';
      if (scaleFx) scaleFx.innerHTML = '';
      imgEl.classList.add('hidden');
      imgEl.removeAttribute('src');
      emptyEl?.classList.remove('hidden');
      weightEl.textContent = '0.00 KG';
      tierEl.textContent = t('scale_empty_tier');
      tierEl.style.background = '#8d99ae';
      if (sizeEl) sizeEl.textContent = '';
      nameEl.textContent = t('scale_empty_name');
      if (subEl) subEl.textContent = t('scale_empty_sub');
      priceEl.textContent = '0g';
      if (lockBtn) {
        lockBtn.disabled = true;
        lockBtn.textContent = t('scale_keep');
      }
      if (sellBtn) {
        sellBtn.disabled = true;
        sellBtn.textContent = t('scale_sell');
      }
      return;
    }

    const catalogEntry = pool.find((p) => p.id === item.itemId) || pool[0];
    const sprUrl = item.sprite?.dataUrl || catalogEntry?.sprite?.dataUrl || '';
    const rIdx = item.rarityIndex ?? catalogEntry?.rarityIndex ?? 0;
    const rColor = item.rarityColor || catalogEntry?.rarityColor || RARITY_TIERS[rIdx]?.color || '#6ba6be';
    const isRareGlow = rIdx >= 3 && rIdx !== 5;
    const isLegendGlow = rIdx >= 6;
    const isLocked = this.lockedFishUids.has(item.uid);
    const isJunk = item.category === 'junk';

    if (dialRing) {
      dialRing.className = `scale-dial-ring ${isRareGlow ? 'is-rare-glow' : ''} ${isLegendGlow ? 'is-legend-glow' : ''}`.trim();
      dialRing.style.setProperty('--scale-accent', rColor);
    }
    if (scaleFx) {
      scaleFx.innerHTML = '';
      if (isRareGlow) {
        const spCount = isLegendGlow ? 7 : 4;
        const pts = [
          [18, 22], [82, 20], [20, 78], [80, 76], [50, 12], [12, 50], [88, 52],
        ];
        for (let i = 0; i < spCount; i++) {
          const sp = document.createElement('span');
          sp.className = `inv-sparkle ${i % 2 === 0 ? 'is-star' : 'is-dot'}`;
          sp.style.left = `${pts[i][0]}%`;
          sp.style.top = `${pts[i][1]}%`;
          sp.style.animationDelay = `${(i * 0.24).toFixed(2)}s`;
          scaleFx.appendChild(sp);
        }
      }
    }

    if (sprUrl) {
      imgEl.src = sprUrl;
      imgEl.classList.remove('hidden');
      emptyEl?.classList.add('hidden');
    } else {
      imgEl.classList.add('hidden');
      emptyEl?.classList.remove('hidden');
    }

    weightEl.textContent = `${Number(item.weightKg || 0).toFixed(2)} ${t('unit_kg').toUpperCase()}`;
    tierEl.textContent = tRarity(item.rarityId, item.rarityName || 'COMMON').toUpperCase();
    tierEl.style.background = rColor;
    if (sizeEl) sizeEl.textContent = tSizeShort(item.sizeShort);
    nameEl.textContent = tItemName(item.name);
    if (subEl) {
      subEl.textContent = isJunk
        ? t('scale_sub_junk', { n: item.scrapYield || 2 })
        : isLocked
          ? t('scale_sub_locked')
          : t('scale_sub_fresh');
    }
    priceEl.textContent = `+${item.goldValue.toLocaleString()} ${t('unit_gold')}`;

    if (lockBtn) {
      lockBtn.disabled = false;
      lockBtn.textContent = isLocked ? t('scale_unlock') : t('scale_keep');
    }
    if (sellBtn) {
      sellBtn.disabled = isLocked;
      sellBtn.textContent = isLocked ? t('scale_locked') : `${t('scale_sell')} +${item.goldValue} ${t('unit_gold')}`;
    }
  }

  renderBestiaryCodex(state, pool) {
    const caughtMap = state.caughtSpecies || {};
    const totalSpecies = pool.length;
    let discoveredTotal = 0;
    let totalCatches = 0;
    let heaviestRecord = 0;

    // Group species by rarityIndex for clear class gradation
    const buckets = new Map();
    pool.forEach((entry) => {
      const rIdx = entry.rarityIndex ?? 1;
      if (!buckets.has(rIdx)) buckets.set(rIdx, []);
      buckets.get(rIdx).push(entry);

      const rec = caughtMap[entry.id];
      if (rec) {
        discoveredTotal += 1;
        totalCatches += Number(rec.count) || 1;
        if (Number(rec.maxWeight) > heaviestRecord) heaviestRecord = Number(rec.maxWeight);
      }
    });

    const pct = totalSpecies > 0 ? Math.round((discoveredTotal / totalSpecies) * 1000) / 10 : 0;

    const elTabCount = document.getElementById('shop-codex-count');
    if (elTabCount) elTabCount.textContent = `${discoveredTotal}/${totalSpecies}`;
    const elOverallCount = document.getElementById('codex-overall-count');
    if (elOverallCount) elOverallCount.textContent = t('codex_discovered', { c: discoveredTotal, t: totalSpecies });
    const elOverallPct = document.getElementById('codex-overall-pct');
    if (elOverallPct) elOverallPct.textContent = `${pct.toFixed(1)}%`;
    const elTotalCatches = document.getElementById('codex-total-catches');
    if (elTotalCatches) elTotalCatches.textContent = t('codex_total_caught', { n: totalCatches.toLocaleString() });
    const elRecord = document.getElementById('codex-record-weight');
    if (elRecord) elRecord.textContent = heaviestRecord > 0 ? t('codex_record', { w: heaviestRecord.toFixed(1) }) : t('codex_record_none');
    const elOrderBtn = document.getElementById('btn-codex-order');
    if (elOrderBtn) elOrderBtn.textContent = this.codexOrderDesc ? t('codex_order_desc') : t('codex_order_asc');
    const elBar = document.getElementById('codex-overall-bar');
    if (elBar) elBar.style.width = `${Math.min(100, pct)}%`;

    // Ordered tier indices
    const tierIndices = Array.from(buckets.keys()).sort((a, b) => (this.codexOrderDesc ? b - a : a - b));

    // Render Class / Rarity Gradation Strip
    const strip = document.getElementById('codex-tier-strip');
    if (strip) {
      strip.innerHTML = '';

      const allPill = document.createElement('button');
      allPill.type = 'button';
      allPill.className = `tier-grad-pill ${this.codexTierFilter === 'all' ? 'active' : ''}`;
      allPill.style.setProperty('--tier-col', '#e6be7a');
      allPill.innerHTML = `
        <span class="tier-grad-dot"></span>
        <span>${t('codex_all_classes')}</span>
        <span class="tier-grad-count">${discoveredTotal}/${totalSpecies}</span>
        <span class="tier-grad-bar"><span style="width:${pct}%"></span></span>
      `;
      allPill.addEventListener('click', () => {
        this.codexTierFilter = 'all';
        this.renderBestiaryCodex(state, pool);
      });
      strip.appendChild(allPill);

      // Always list pills in ascending rarity order so gradation reads naturally left -> right
      const ascIndices = Array.from(buckets.keys()).sort((a, b) => a - b);
      ascIndices.forEach((rIdx) => {
        const list = buckets.get(rIdx) || [];
        const tier = RARITY_TIERS[rIdx] || { name: 'Common', color: '#8d99ae', stars: 1 };
        const caughtInTier = list.filter((e) => Boolean(caughtMap[e.id])).length;
        const tierPct = list.length > 0 ? Math.round((caughtInTier / list.length) * 100) : 0;
        const isComplete = list.length > 0 && caughtInTier === list.length;

        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = `tier-grad-pill ${this.codexTierFilter === rIdx ? 'active' : ''} ${isComplete ? 'is-complete' : ''}`.trim();
        pill.style.setProperty('--tier-col', tier.color);
        pill.innerHTML = `
          <span class="tier-grad-dot"></span>
          <span>${tRarity(tier.id, tier.name).toUpperCase()}</span>
          <span class="tier-grad-count">${caughtInTier}/${list.length}${isComplete ? ' ★' : ''}</span>
          <span class="tier-grad-bar"><span style="width:${tierPct}%"></span></span>
        `;
        pill.addEventListener('click', () => {
          this.codexTierFilter = this.codexTierFilter === rIdx ? 'all' : rIdx;
          this.renderBestiaryCodex(state, pool);
        });
        strip.appendChild(pill);
      });
    }

    // Update Selected Specimen Spotlight Bookmark
    const spotEl = document.getElementById('codex-spotlight');
    const selectedEntry = this.codexSelectedId ? pool.find((p) => p.id === this.codexSelectedId) : null;
    if (spotEl) {
      if (!selectedEntry) {
        spotEl.classList.add('hidden');
      } else {
        const rec = caughtMap[selectedEntry.id];
        const rIdx = selectedEntry.rarityIndex ?? 1;
        const tier = RARITY_TIERS[rIdx] || RARITY_TIERS[1];
        const isCosmic = rIdx >= 10;
        const starsStr =
          (tier.stars || 0) >= 9
            ? 'Ω'.repeat(Math.max(1, Math.min(5, tier.stars - 8)))
            : (tier.stars || 0) > 0
              ? '★'.repeat(Math.min(8, tier.stars))
              : '·';

        spotEl.classList.remove('hidden');
        spotEl.classList.toggle('is-cosmic', isCosmic && Boolean(rec));
        spotEl.style.setProperty('--spot-col', tier.color);

        const imgEl = document.getElementById('spotlight-img');
        if (imgEl) {
          imgEl.src = selectedEntry.sprite?.dataUrl || '';
          imgEl.classList.toggle('is-locked', !rec);
        }
        const tBadge = document.getElementById('spotlight-tier');
        if (tBadge) {
          tBadge.textContent = tRarity(tier.id, tier.name).toUpperCase();
          tBadge.style.background = tier.color;
        }
        const sStars = document.getElementById('spotlight-stars');
        if (sStars) sStars.textContent = starsStr;
        const sName = document.getElementById('spotlight-name');
        if (sName) sName.textContent = rec ? tItemName(selectedEntry.name) : `??? (${tRarity(tier.id, tier.name)})`;
        const sMeta = document.getElementById('spotlight-meta');
        if (sMeta) {
          const habitat = this.getSpeciesHabitatHint(selectedEntry, true);
          if (rec) {
            sMeta.textContent = `${t('codex_spot_caught', {
              c: rec.count,
              w: Number(rec.maxWeight || 0).toFixed(2),
              g: selectedEntry.baseGold || selectedEntry.baseValue || 10,
              t: tRarity(tier.id, tier.name),
            })}${habitat ? ` • ${habitat}` : ''}`;
          } else {
            sMeta.textContent = t('codex_spot_missing', {
              t: tRarity(tier.id, tier.name),
              z: habitat || t('zone_0'),
            });
          }
        }
      }
    }

    // Render Grouped Chapters by Rarity Tier
    const chaptersRoot = document.getElementById('codex-species-grid');
    if (!chaptersRoot) return;
    chaptersRoot.innerHTML = '';

    let renderedAny = false;
    tierIndices.forEach((rIdx) => {
      if (this.codexTierFilter !== 'all' && this.codexTierFilter !== rIdx) return;

      const allInTier = buckets.get(rIdx) || [];
      const caughtInTier = allInTier.filter((e) => Boolean(caughtMap[e.id])).length;
      const filtered = allInTier.filter((e) => {
        const isCaught = Boolean(caughtMap[e.id]);
        if (this.codexStatusFilter === 'caught') return isCaught;
        if (this.codexStatusFilter === 'missing') return !isCaught;
        return true;
      });
      if (filtered.length === 0) return;

      renderedAny = true;
      const tier = RARITY_TIERS[rIdx] || { name: 'Common', color: '#8d99ae', stars: 1 };
      const tierPct = allInTier.length > 0 ? Math.round((caughtInTier / allInTier.length) * 100) : 0;
      const isComplete = allInTier.length > 0 && caughtInTier === allInTier.length;
      const isCosmic = rIdx >= 10;
      const starsStr =
        (tier.stars || 0) >= 9
          ? 'Ω'.repeat(Math.max(1, Math.min(5, tier.stars - 8)))
          : (tier.stars || 0) > 0
            ? '★'.repeat(Math.min(8, tier.stars))
            : '·';

      const chapter = document.createElement('section');
      chapter.className = 'bestiary-chapter';
      chapter.style.setProperty('--tier-col', tier.color);
      chapter.innerHTML = `
        <div class="bestiary-chapter-head">
          <div class="chapter-head-left">
            <span class="chapter-title">${tRarity(tier.id, tier.name).toUpperCase()}</span>
            <span class="chapter-stars">${starsStr}</span>
          </div>
          <div class="chapter-head-right">
            <span class="chapter-count">${caughtInTier} / ${allInTier.length}</span>
            <span class="chapter-mini-bar"><span style="width:${tierPct}%"></span></span>
            ${isComplete ? `<span class="chapter-complete-tag">${t('codex_complete')}</span>` : ''}
          </div>
        </div>
        <div class="codex-grid"></div>
      `;

      const grid = chapter.querySelector('.codex-grid');
      filtered.forEach((entry) => {
        const rec = caughtMap[entry.id];
        const locName = tItemName(entry.name);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `codex-card ${rec ? '' : 'locked'} ${isCosmic ? 'is-cosmic' : ''} ${this.codexSelectedId === entry.id ? 'is-selected' : ''}`.trim();
        card.style.setProperty('--tier-col', tier.color);
        card.innerHTML = `
          ${rec ? `<span class="codex-count-badge">×${rec.count}</span>` : ''}
          <div class="codex-icon-wrap">
            <img src="${entry.sprite?.dataUrl || ''}" alt="" />
          </div>
          <div class="codex-name" title="${rec ? locName : t('codex_undiscovered')}">${rec ? locName : '???'}</div>
          <div class="codex-meta">${rec ? t('codex_best', { w: rec.maxWeight }) : t('codex_undiscovered')}</div>
        `;
        card.addEventListener('click', () => {
          this.codexSelectedId = this.codexSelectedId === entry.id ? null : entry.id;
          this.renderBestiaryCodex(state, pool);
        });
        grid.appendChild(card);
      });

      chaptersRoot.appendChild(chapter);
    });

    if (!renderedAny) {
      chaptersRoot.innerHTML = `<div class="empty-state-box">No specimens match this filter yet. Cast your line to discover more!</div>`;
    }
  }

  findCatalogEntryByName(speciesName) {
    const pool = this.catalog?.lootCatalog || [];
    return pool.find((e) => e.name === speciesName) || null;
  }

  openWorkbenchCategory(cat) {
    this.wbCatFilter = cat || 'rod';
    document.querySelectorAll('[data-wb-cat]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-wb-cat') === this.wbCatFilter);
    });
    this.activateShopTab('workbench');
    if (this._lastShopState) this.renderWorkbenchTab(this._lastShopState);
  }

  buildRecipeChipsHtml(state, recipe) {
    if (!recipe) return '';
    const ev = evaluateCraftRecipe(state, recipe);
    const miniSlots = (ev.itemChecks || []).map((c) => {
      const entry = this.findCatalogEntryByName(c.name);
      const sprUrl = entry?.sprite?.dataUrl || '';
      const label = `${tItemName(c.name)} (${Math.min(c.have, c.need)}/${c.need})`;
      return `<span class="wb-mini-slot ${c.met ? 'is-met' : ''}" title="${label}">${sprUrl ? `<img src="${sprUrl}" alt="${label}" />` : '?'}</span>`;
    });
    const goldMet = ev.goldHave >= ev.goldNeed;
    const goldChip = ev.goldNeed > 0
      ? `<span class="craft-req-chip ${goldMet ? 'is-met' : ''}">${t('req_gold', { need: ev.goldNeed.toLocaleString() })}</span>`
      : '';
    return `<div class="wb-mini-icons">${miniSlots.join('')}${goldChip}</div>`;
  }

  renderChestTab(state) {
    const gridEl = document.getElementById('chest-storage-grid');
    const countEl = document.getElementById('shop-chest-count');
    const inv = Array.isArray(state.inventory) ? state.inventory : [];
    if (countEl) countEl.textContent = `${inv.length}`;
    if (!gridEl) return;

    gridEl.innerHTML = '';
    const filter = this.chestFilter || 'all';
    const filtered = inv.filter((it) => {
      if (filter === 'fish') return it.category === 'fish';
      if (filter === 'artifact') return it.category === 'artifact';
      if (filter === 'locked') return this.lockedFishUids.has(it.uid);
      return true;
    }).sort((a, b) => (b.rarityIndex - a.rarityIndex) || (b.goldValue - a.goldValue));

    if (filtered.length === 0) {
      gridEl.innerHTML = `<div class="empty-state-box">${t('chest_empty')}</div>`;
      return;
    }

    const pool = this.catalog?.lootCatalog || [];
    filtered.forEach((it) => {
      const catEntry = pool.find((p) => p.id === it.itemId || p.name === it.name);
      const sprUrl = it.sprite?.dataUrl || catEntry?.sprite?.dataUrl || '';
      const rColor = it.rarityColor || RARITY_TIERS[it.rarityIndex]?.color || '#8aa5b5';
      const isLocked = this.lockedFishUids.has(it.uid);

      const card = document.createElement('div');
      card.className = `chest-item-card ${isLocked ? 'is-kept' : ''}`.trim();
      card.style.setProperty('--item-col', rColor);
      card.innerHTML = `
        <div class="chest-item-head">
          <span class="chest-tier-dot" style="background:${rColor}"></span>
          <span class="chest-tier-lbl">${tRarity(it.rarityId, it.rarityName || '').toUpperCase()}</span>
          <span class="chest-val">${it.goldValue} ${t('unit_gold')}</span>
        </div>
        <div class="chest-item-thumb">${sprUrl ? `<img src="${sprUrl}" alt="${tItemName(it.name)}" />` : ''}</div>
        <div class="chest-item-name">${tItemName(it.name)}</div>
        <div class="chest-item-sub">${Number(it.weightKg || 0).toFixed(2)} ${t('unit_kg')}</div>
        <button type="button" class="chest-keep-btn ${isLocked ? 'is-kept' : ''}">
          ${isLocked ? t('chest_unlock_btn') : t('chest_lock_btn')}
        </button>
      `;
      card.querySelector('button').addEventListener('click', () => {
        if (this.lockedFishUids.has(it.uid)) this.lockedFishUids.delete(it.uid);
        else this.lockedFishUids.add(it.uid);
        this.renderChestTab(state);
      });
      gridEl.appendChild(card);
    });
  }

  getSpeciesHabitatHint(entry, includeBiome = true) {
    if (!entry) return '';
    if (entry.category === 'artifact') return t('wb_hint_artifact');
    const tier = RARITY_TIERS[entry.rarityIndex ?? 1] || RARITY_TIERS[1];
    const zoneKey = `zone_${Math.max(0, Math.min(3, tier.minZone || 0))}`;
    const parts = [];
    if (includeBiome && entry.biomeId) {
      const b = BIOMES.find((x) => x.id === entry.biomeId);
      if (b) parts.push(tBiome(b).name);
    }
    parts.push(t(zoneKey));
    if (entry.rainBoost) parts.push(t('wb_hint_rain'));
    if (entry.nightBoost) parts.push(t('wb_hint_night'));
    return parts.join(' · ');
  }

  renderWorkbenchTab(state) {
    const listEl = document.getElementById('wb-recipe-list');
    const readyBadge = document.getElementById('shop-wb-ready');
    const wbStatus = getWorkbenchStatus(state);
    if (readyBadge) {
      readyBadge.textContent = `${wbStatus.readyCount}`;
      readyBadge.classList.toggle('hidden', wbStatus.readyCount <= 0);
    }
    if (!listEl) return;
    listEl.innerHTML = '';

    const cat = this.wbCatFilter || 'rod';
    let entries = [];
    if (cat === 'rod') {
      const unlocked = Array.isArray(state.unlockedRods) ? state.unlockedRods : ['rod_01_driftwood'];
      const equipped = state.equippedRodId || 'rod_01_driftwood';
      entries = UNIQUE_RODS.filter((r) => r.source === 'shop' && r.recipe).map((r) => ({
        id: r.id,
        name: tRod(r).name,
        desc: tRod(r).desc,
        color: r.color,
        iconUrl: this.catalog.rods?.[r.id]?.dataUrl || `./assets/rods/${r.id}.png`,
        bonuses: tRodBonuses(r.bonuses),
        recipe: r.recipe,
        isOwned: unlocked.includes(r.id),
        isEquipped: equipped === r.id,
        onAction: () => this.cb.onBuyOrEquipRod && this.cb.onBuyOrEquipRod(r.id),
      }));
    } else {
      const cfg = {
        reel: { list: CRAFTABLE_REELS, unlocked: state.unlockedReels || ['reel_1'], equipped: state.equippedReelId || 'reel_1' },
        line: { list: CRAFTABLE_LINES, unlocked: state.unlockedLines || ['line_1'], equipped: state.equippedLineId || 'line_1' },
        bait: { list: CRAFTABLE_BAITS, unlocked: state.unlockedBaits || ['worm'], equipped: state.selectedBaitId || 'worm' },
      }[cat];
      if (cfg) {
        entries = cfg.list.filter((x) => x.recipe).map((x) => ({
          id: x.id,
          name: tGear(x).name,
          desc: tGear(x).desc,
          color: x.color,
          iconUrl: this.getGearIconUrl(cat, x),
          bonuses: tRodBonuses(x.bonuses),
          recipe: x.recipe,
          isOwned: cfg.unlocked.includes(x.id),
          isEquipped: cfg.equipped === x.id,
          onAction: () => this.cb.onCraftOrEquipGear && this.cb.onCraftOrEquipGear(cat, x.id),
        }));
      }
    }

    entries.forEach((item) => {
      const ev = evaluateCraftRecipe(state, item.recipe);
      const card = document.createElement('div');
      card.className = `wb-recipe-card ${item.isOwned ? 'is-crafted' : ev.canCraft ? 'is-ready' : ''}`.trim();

      const slotsHtml = (ev.itemChecks || []).map((c) => {
        const entry = this.findCatalogEntryByName(c.name);
        const sprUrl = entry?.sprite?.dataUrl || '';
        const dispName = tItemName(c.name);
        const tierLabel = entry ? tRarity(entry.rarityId, entry.rarityName || '') : '';
        const habitatHint = this.getSpeciesHabitatHint(entry);
        const met = item.isOwned || c.met;
        return `
          <div class="wb-ing-slot ${met ? 'is-met' : ''}" title="${dispName}${tierLabel ? ` (${tierLabel})` : ''}">
            <span class="wb-ing-count">${item.isOwned ? '✓' : `${Math.min(c.have, c.need)}/${c.need}`}</span>
            <div class="wb-ing-thumb">${sprUrl ? `<img src="${sprUrl}" alt="${dispName}" />` : ''}</div>
            <div class="wb-ing-name">${dispName}</div>
            ${habitatHint ? `<div class="wb-ing-hint">${habitatHint}</div>` : ''}
          </div>
        `;
      }).join('');

      const goldMet = item.isOwned || ev.goldHave >= ev.goldNeed;
      let actionHtml = '';
      if (item.isEquipped) {
        actionHtml = `<button type="button" class="wood-action-btn" disabled>${t('gear_equipped_btn')}</button>`;
      } else if (item.isOwned) {
        actionHtml = `<button type="button" class="wood-action-btn accent">${t('gear_equip_btn')}</button>`;
      } else {
        actionHtml = `<button type="button" class="wood-action-btn ${ev.canCraft ? 'accent' : ''}" ${!ev.canCraft ? 'disabled' : ''}>${t('wb_craft_now')}</button>`;
      }

      card.innerHTML = `
        <div class="wb-recipe-head">
          <div class="wb-target-group">
            <div class="rod-icon-box" style="--rod-col:${item.color || '#3b5b6e'}">
              <img src="${item.iconUrl}" alt="${item.name}" />
            </div>
            <div class="wb-target-meta">
              <h3 class="rod-name">${item.name}</h3>
              <p class="rod-desc">${item.desc}</p>
              <div class="rod-bonus-row">
                ${item.bonuses.map((b) => `<span class="rod-bonus-pill">${b}</span>`).join('')}
              </div>
            </div>
          </div>
          ${item.isOwned ? `<span class="rod-source-badge src-shop">${t('wb_crafted_badge')}</span>` : ''}
        </div>
        <div class="wb-ingredients-label">${t('wb_need_ing')}</div>
        <div class="wb-ingredients-grid">${slotsHtml}</div>
        <div class="wb-recipe-foot">
          <span class="craft-req-chip ${goldMet ? 'is-met' : ''}">${t('req_gold', { need: ev.goldNeed.toLocaleString() })}</span>
          ${actionHtml}
        </div>
      `;

      const btn = card.querySelector('button');
      if (btn && !btn.disabled) {
        btn.addEventListener('click', () => item.onAction());
      }
      listEl.appendChild(card);
    });
  }

  getGearIconUrl(category, item) {
    if (item?.id && this.catalog?.tackle?.[item.id]?.dataUrl) {
      return this.catalog.tackle[item.id].dataUrl;
    }
    const upgSprites = this.catalog?.sheet3?.upgrades;
    if (category === 'bait') {
      return this.getBaitIconUrl(item.baitIndex ?? 0);
    }
    if (category === 'reel') {
      const arr = upgSprites?.reels || [];
      return arr[Math.min(arr.length - 1, item.spriteIdx || 0)]?.dataUrl || '';
    }
    if (category === 'line') {
      const arr = upgSprites?.lines || [];
      return arr[Math.min(arr.length - 1, item.spriteIdx || 0)]?.dataUrl || '';
    }
    return '';
  }

  renderGearCraftTab(state) {
    const upgList = document.getElementById('upgrade-cards-list');
    if (!upgList) return;
    upgList.innerHTML = '';

    const cat = this.gearCatFilter || 'reel';
    const cfg = {
      reel: { list: CRAFTABLE_REELS, unlocked: state.unlockedReels || ['reel_1'], equipped: state.equippedReelId || 'reel_1' },
      line: { list: CRAFTABLE_LINES, unlocked: state.unlockedLines || ['line_1'], equipped: state.equippedLineId || 'line_1' },
      bait: { list: CRAFTABLE_BAITS, unlocked: state.unlockedBaits || ['worm'], equipped: state.selectedBaitId || 'worm' },
    }[cat];
    if (!cfg) return;

    cfg.list.forEach((item) => {
      const isOwned = cfg.unlocked.includes(item.id);
      const isEquipped = cfg.equipped === item.id;
      const gText = tGear(item);
      const bonuses = tRodBonuses(item.bonuses);
      const iconUrl = this.getGearIconUrl(cat, item);

      let bottomLeftHtml = `<span class="rod-hint">Ур. ${item.tier}/5</span>`;
      let actionHtml = '';
      let canClick = false;

      if (isEquipped) {
        actionHtml = `<button type="button" class="wood-action-btn" disabled>${t('gear_equipped_btn')}</button>`;
      } else if (isOwned) {
        canClick = true;
        actionHtml = `<button type="button" class="wood-action-btn accent">${t('gear_equip_btn')}</button>`;
      } else {
        const ev = evaluateCraftRecipe(state, item.recipe);
        bottomLeftHtml = this.buildRecipeChipsHtml(state, item.recipe);
        canClick = true;
        actionHtml = `<button type="button" class="wood-action-btn ${ev.canCraft ? 'accent' : ''}">${t('wb_go_workbench')}</button>`;
      }

      const card = document.createElement('div');
      card.className = `rod-card ${isEquipped ? 'is-equipped' : ''} ${!isOwned ? 'is-locked is-shop-locked' : ''}`.trim();
      card.innerHTML = `
        <div class="rod-card-top">
          <div class="rod-icon-box" style="--rod-col:${item.color || '#3b5b6e'}">
            <img src="${iconUrl}" alt="${gText.name}" />
          </div>
          <div class="rod-info">
            <div class="rod-title-row">
              <h3 class="rod-name">${gText.name}</h3>
              <span class="rod-source-badge src-shop">T${item.tier}</span>
            </div>
            <p class="rod-desc">${gText.desc}</p>
            <div class="rod-bonus-row">
              ${bonuses.map((b) => `<span class="rod-bonus-pill">${b}</span>`).join('')}
            </div>
          </div>
        </div>
        <div class="rod-card-bottom">
          ${bottomLeftHtml}
          ${actionHtml}
        </div>
      `;

      const btn = card.querySelector('button');
      if (btn && canClick) {
        btn.addEventListener('click', () => {
          if (isOwned) {
            if (this.cb.onCraftOrEquipGear) this.cb.onCraftOrEquipGear(cat, item.id);
          } else {
            this.openWorkbenchCategory(cat);
          }
        });
      }
      upgList.appendChild(card);
    });
  }

  renderRodsTab(state) {
    const listEl = document.getElementById('rods-cards-list');
    const countEl = document.getElementById('shop-rods-count');
    const unlocked = Array.isArray(state.unlockedRods) ? state.unlockedRods : ['rod_01_driftwood'];
    const equippedId = state.equippedRodId || 'rod_01_driftwood';
    const discovered = Object.keys(state.caughtSpecies || {}).length;

    if (countEl) countEl.textContent = `${unlocked.length}/${UNIQUE_RODS.length}`;
    if (!listEl) return;

    listEl.innerHTML = '';
    const filter = this.rodSourceFilter || 'all';
    const visibleRods = UNIQUE_RODS.filter((r) => filter === 'all' || r.source === filter);

    visibleRods.forEach((rod) => {
      const isOwned = unlocked.includes(rod.id);
      const isEquipped = equippedId === rod.id;
      const rodText = tRod(rod);
      const bonuses = tRodBonuses(rod.bonuses);
      const sprUrl = this.catalog.rods?.[rod.id]?.dataUrl || `./assets/rods/${rod.id}.png`;

      const srcBadgeKey =
        rod.source === 'shop' ? 'rod_src_shop' :
        rod.source === 'bestiary' ? 'rod_src_bestiary' :
        rod.source === 'npc' ? 'rod_src_npc' :
        'rod_src_drop';
      const srcClass = `src-${rod.source}`;

      let actionHtml = '';
      let bottomLeftHtml = `<span class="rod-hint">${rodText.hint}</span>`;
      if (isEquipped) {
        actionHtml = `<button type="button" class="wood-action-btn" disabled>${t('rod_equipped')}</button>`;
      } else if (isOwned) {
        actionHtml = `<button type="button" class="wood-action-btn accent">${t('rod_equip')}</button>`;
      } else if (rod.source === 'shop') {
        const ev = evaluateCraftRecipe(state, rod.recipe);
        bottomLeftHtml = rod.recipe ? this.buildRecipeChipsHtml(state, rod.recipe) : bottomLeftHtml;
        actionHtml = `<button type="button" class="wood-action-btn ${ev.canCraft ? 'accent' : ''}">${t('wb_go_workbench')}</button>`;
      } else if (rod.source === 'bestiary') {
        bottomLeftHtml = `<span class="rod-hint">${t('rod_locked_bestiary', { c: Math.min(discovered, rod.bestiaryReq), req: rod.bestiaryReq })}</span>`;
        actionHtml = `<button type="button" class="wood-action-btn" disabled>${discovered}/${rod.bestiaryReq}</button>`;
      } else if (rod.source === 'npc') {
        actionHtml = `<button type="button" class="wood-action-btn" disabled>${t('rod_locked_npc')}</button>`;
      } else {
        actionHtml = `<button type="button" class="wood-action-btn" disabled>${t('rod_locked_drop')}</button>`;
      }

      const card = document.createElement('div');
      card.className = `rod-card ${isEquipped ? 'is-equipped' : ''} ${!isOwned ? 'is-locked' : ''} ${!isOwned && rod.source === 'shop' ? 'is-shop-locked' : ''}`.trim();
      card.innerHTML = `
        <div class="rod-card-top">
          <div class="rod-icon-box" style="--rod-col:${rod.color || '#3b5b6e'}">
            <img src="${sprUrl}" alt="${rodText.name}" />
          </div>
          <div class="rod-info">
            <div class="rod-title-row">
              <h3 class="rod-name">${rodText.name}</h3>
              <span class="rod-source-badge ${srcClass}">${t(srcBadgeKey)}</span>
            </div>
            <p class="rod-desc">${rodText.desc}</p>
            <div class="rod-bonus-row">
              ${bonuses.map((b) => `<span class="rod-bonus-pill">${b}</span>`).join('')}
            </div>
          </div>
        </div>
        <div class="rod-card-bottom">
          ${bottomLeftHtml}
          ${actionHtml}
        </div>
      `;

      const btn = card.querySelector('button');
      if (btn && !btn.disabled && (isOwned || rod.source === 'shop')) {
        btn.addEventListener('click', () => {
          if (isOwned) {
            if (this.cb.onBuyOrEquipRod) this.cb.onBuyOrEquipRod(rod.id);
          } else {
            this.openWorkbenchCategory('rod');
          }
        });
      }
      listEl.appendChild(card);
    });
  }

  renderShopAndModals(state) {
    if (!this.catalog?.loaded) return;
    const upgSprites = this.catalog.sheet3.upgrades;
    const s2 = this.catalog.sheet2;
    const pool = this.catalog.lootCatalog;

    // 0. Bait Selector Popover (uses crafted/unlocked baits!)
    const unlockedBaits = Array.isArray(state.unlockedBaits) ? state.unlockedBaits : ['worm'];
    this.baitPopoverList.innerHTML = '';
    CRAFTABLE_BAITS.forEach((b) => {
      const unlocked = unlockedBaits.includes(b.id);
      const baitIcon = this.getBaitIconUrl(b.baitIndex);
      const gText = tGear(b);
      const btn = document.createElement('button');
      btn.className = `bait-row-btn ${state.selectedBaitId === b.id ? 'selected' : ''}`;
      btn.disabled = !unlocked;
      btn.innerHTML = `
        <img src="${baitIcon}" alt="" />
        <div>
          <div><strong>${gText.name}</strong></div>
          <div style="font-size:9px;color:#593826">
            ${unlocked ? tRodBonuses(b.bonuses).join(' • ') : t('gear_craft_btn')}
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

    // 1. Active 4-Slot Loadout Bar (Rod + Reel + Line + Bait)
    const showcase = document.getElementById('equipment-showcase');
    const equippedRod = UNIQUE_RODS.find((r) => r.id === state.equippedRodId) || UNIQUE_RODS[0];
    const equippedReel = CRAFTABLE_REELS.find((r) => r.id === state.equippedReelId) || CRAFTABLE_REELS[0];
    const equippedLine = CRAFTABLE_LINES.find((l) => l.id === state.equippedLineId) || CRAFTABLE_LINES[0];
    const equippedBait = CRAFTABLE_BAITS.find((b) => b.id === state.selectedBaitId) || CRAFTABLE_BAITS[0];

    const rodIconUrl = this.catalog.rods?.[equippedRod?.id]?.dataUrl || '';
    const reelIconUrl = this.getGearIconUrl('reel', equippedReel);
    const lineIconUrl = this.getGearIconUrl('line', equippedLine);
    const baitIconUrl = this.getGearIconUrl('bait', equippedBait);

    showcase.innerHTML = `
      <span class="equip-chip"><img src="${rodIconUrl}" alt=""/> ${tRod(equippedRod).name}</span>
      <span class="equip-chip"><img src="${reelIconUrl}" alt=""/> ${tGear(equippedReel).name}</span>
      <span class="equip-chip"><img src="${lineIconUrl}" alt=""/> ${tGear(equippedLine).name}</span>
      <span class="equip-chip"><img src="${baitIconUrl}" alt=""/> ${tGear(equippedBait).name}</span>
    `;

    // 1b. Unique Collectible Rods Tab (20 Rods: Craft / Bestiary / Fished-Up Drops / NPC)
    this.renderRodsTab(state);

    // 1c. Dedicated Visual Workbench Tab (Exact Fish Species + Trophy Recipes)
    this.renderWorkbenchTab(state);

    // 2. Craftable Tackle Grid (Reels / Lines / Baits)
    this.renderGearCraftTab(state);

    // 3. Fish & Junk Market Tab (Harbor Ice Cooler & Brass Weighing Scale)
    this._lastShopState = state;
    document.getElementById('shop-fish-count').textContent = `${state.inventory.length}`;
    const totalGold = state.inventory.reduce((sum, f) => sum + f.goldValue, 0);
    const totalWeight = state.inventory.reduce((sum, f) => sum + (Number(f.weightKg) || 0), 0);
    const junkItems = state.inventory.filter((f) => f.category === 'junk');
    document.getElementById('basket-total-gold').textContent = `${totalGold.toLocaleString()} ${t('unit_gold')}`;
    const elTotalWeight = document.getElementById('basket-total-weight');
    if (elTotalWeight) elTotalWeight.textContent = `${totalWeight.toFixed(1)} ${t('unit_kg')}`;
    const btnSellAll = document.getElementById('btn-sell-all');
    if (btnSellAll) btnSellAll.disabled = state.inventory.length === 0;

    const invList = document.getElementById('inventory-fish-list');
    invList.innerHTML = '';
    let selectedItem = null;

    if (state.inventory.length === 0) {
      this.selectedMarketUid = null;
      invList.innerHTML = `<div class="empty-state-box">${t('ice_empty')}</div>`;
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

      selectedItem = sortedInv.find((it) => it.uid === this.selectedMarketUid) || sortedInv[0];
      this.selectedMarketUid = selectedItem ? selectedItem.uid : null;
      const { neededNames: wbNeededNames } = getWorkbenchStatus(state);

      sortedInv.forEach((item) => {
        const catalogEntry = pool.find((p) => p.id === item.itemId) || pool[0];
        const sprUrl = item.sprite?.dataUrl || catalogEntry?.sprite?.dataUrl || '';
        const rIdx = item.rarityIndex ?? catalogEntry?.rarityIndex ?? 0;
        const rColor = item.rarityColor || catalogEntry?.rarityColor || RARITY_TIERS[rIdx]?.color || '#6ba6be';
        const rName = item.rarityName || catalogEntry?.rarityName || RARITY_TIERS[rIdx]?.name || 'COMMON';
        const sizeTag = item.sizeShort ? `[${item.sizeShort}] ` : '';
        const isSelected = selectedItem && item.uid === selectedItem.uid;
        const isLocked = this.lockedFishUids.has(item.uid);
        const isNeededForWb = wbNeededNames.has(item.name);

        const isRareGlow = rIdx >= 3 && rIdx !== 5;
        const isLegendGlow = rIdx >= 6;
        const sparkleHtml = isRareGlow
          ? `<div class="inv-fx-particles" aria-hidden="true">
              <span class="inv-sparkle is-star" style="left:16%;top:20%;animation-delay:0s"></span>
              <span class="inv-sparkle is-dot" style="left:82%;top:24%;animation-delay:0.35s"></span>
              <span class="inv-sparkle is-star" style="left:76%;top:78%;animation-delay:0.7s"></span>
              ${isLegendGlow ? '<span class="inv-sparkle is-dot" style="left:22%;top:74%;animation-delay:0.5s"></span><span class="inv-sparkle is-star" style="left:50%;top:12%;animation-delay:0.95s"></span>' : ''}
            </div>`
          : '';

        const card = document.createElement('button');
        card.type = 'button';
        card.className = `ice-catch-card ${isLegendGlow ? 'card-cosmic is-legend-glow' : ''} ${isRareGlow ? 'is-rare-glow' : ''} ${isSelected ? 'is-selected' : ''}`.trim();
        card.style.setProperty('--card-accent', rColor);
        const locName = tItemName(item.name || 'Unknown Catch');
        const locSizeTag = item.sizeShort ? `[${tSizeShort(item.sizeShort)}] ` : '';
        card.innerHTML = `
          <div class="ice-card-top">
            <span class="ice-tier-pill">${tRarity(item.rarityId, rName).toUpperCase()}</span>
            ${isNeededForWb ? `<span class="ice-wb-badge">${t('wb_badge_market')}</span>` : ''}
            <span class="ice-lock-pin">${isLocked ? '★' : ''}</span>
          </div>
          <div class="ice-card-icon-wrap">
            ${sparkleHtml}
            <img class="ice-card-sprite" src="${sprUrl}" alt="" />
          </div>
          <div class="ice-card-name" title="${locName}">${locSizeTag}${locName}</div>
          <div class="ice-card-footer">
            <span class="ice-card-weight">${item.weightKg ?? 0} ${t('unit_kg')}</span>
            <span class="ice-paper-tag">+${item.goldValue ?? 0} ${t('unit_gold')}</span>
          </div>
        `;
        card.addEventListener('click', () => {
          this.selectedMarketUid = item.uid;
          this.renderShopAndModals(state);
        });
        invList.appendChild(card);
      });
    }

    this.renderHarborScale(selectedItem, pool);

    // 4. Bestiary Achievement Book Tab
    const caughtCount = Object.keys(state.caughtSpecies || {}).length;
    this.renderBestiaryCodex(state, pool);

    // 6. Per-Biome Shore Auto-Rod Builder & Mode Config Modal
    const activeBiomeObj = BIOMES.find((b) => b.id === state.currentBiomeId) || BIOMES[0];
    const activeBiomeId = activeBiomeObj.id;
    const slotState = (state.biomeWinches && state.biomeWinches[activeBiomeId]) || { built: activeBiomeId === 'peninsula', tier: 1, mode: 'speed' };
    const costs = getBiomeWinchCosts(activeBiomeId);
    document.getElementById('winch-modal-title').textContent = `${t('winch_title')} — ${tBiome(activeBiomeObj).name}`;
    const winchBody = document.getElementById('winch-modal-body');

    if (!slotState.built) {
      const hasToken = (state.winchTokens || 0) > 0;
      const canBuild = hasToken || state.gold >= costs.buildCost;
      const winchIcon = this.catalog?.biomes?.auto_rod_winch?.dataUrl || s2.autoFisher.winchRigs[0].dataUrl;
      winchBody.innerHTML = `
        <div style="display:flex;align-items:center;gap:14px;padding:12px;background:var(--parchment-card);border:2px solid var(--wood-border)">
          <img src="${winchIcon}" style="width:52px;height:52px;object-fit:contain" alt="" />
          <div style="flex:1">
            <h3 style="font-size:12px;margin-bottom:4px">${t('winch_construct_title')}</h3>
            <p style="font-size:10px;color:#593826;line-height:1.4">
              ${t('winch_construct_desc')}
            </p>
          </div>
          <button id="btn-build-winch-now" class="wood-action-btn ${canBuild ? 'accent' : ''}" ${!canBuild ? 'disabled' : ''}>
            ${hasToken ? t('winch_build_kit') : t('winch_build_gold', { c: costs.buildCost })}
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
      const upgCost = tier === 1 ? costs.tier2Cost : costs.tier3Cost;
      const hasToken = (state.winchTokens || 0) > 0;
      const canUpg = !isMaxTier && (hasToken || state.gold >= upgCost);
      const rigSprUrl = this.catalog?.biomes?.auto_rod_winch?.dataUrl || s2.autoFisher.winchRigs[Math.min(2, tier - 1)].dataUrl;
      const autoLvl = state.upgrades?.autoEfficiency || 1;
      const liveCycleSec = getAutoRodCycleSec(tier, slotState.mode || 'speed', autoLvl);

      winchBody.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;background:var(--parchment-card);border:2px solid var(--wood-border);margin-bottom:10px">
          <div style="display:flex;align-items:center;gap:12px">
            <img src="${rigSprUrl}" style="width:48px;height:48px;object-fit:contain" alt="" />
            <div>
              <div style="font-size:12px;font-weight:700">${t('winch_tier_title', { t: tier })}</div>
              <div style="font-size:10px;color:#593826">${t('winch_tier_desc')}</div>
            </div>
          </div>
          <button id="btn-upg-winch-tier" class="wood-action-btn ${canUpg ? 'accent' : ''}" ${!canUpg ? 'disabled' : ''}>
            ${isMaxTier ? t('winch_max') : hasToken ? t('winch_upg_kit') : t('winch_upg_gold', { c: upgCost })}
          </button>
        </div>
        <div style="padding:8px 10px;background:#e4efe9;border:2px solid #4d7082;margin-bottom:12px;font-size:10px;line-height:1.5;color:#142630">
          <div><strong>${t('winch_spec_rate', { s: liveCycleSec })}</strong></div>
          <div style="color:#2e5062">${t('winch_spec_odds')}</div>
        </div>
        <div style="font-size:11px;font-weight:700;margin-bottom:4px">${t('winch_mode_head')}</div>
        <div class="drone-modes-row" id="winch-drone-modes"></div>
      `;
      if (canUpg) {
        document.getElementById('btn-upg-winch-tier').addEventListener('click', () => {
          this.cb.onUpgradeWinchSlot(this.activeWinchSlotId);
        });
      }
      const modesWrap = document.getElementById('winch-drone-modes');
      DRONE_MODES.forEach((dm) => {
        const dmt = tDroneMode(dm);
        const dSpr = s2.autoFisher.drones[Math.min(s2.autoFisher.drones.length - 1, dm.droneSpriteIdx)];
        const b = document.createElement('button');
        b.className = `drone-mode-btn ${slotState.mode === dm.id ? 'active' : ''}`;
        b.innerHTML = `
          <img src="${dSpr ? dSpr.dataUrl : ''}" alt="" />
          <strong>${dmt.name}</strong>
          <span style="color:#593826;line-height:1.3">${dmt.desc}</span>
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

    // 8. Rift Portal Modal
    const portalGrid = document.getElementById('portal-biomes-grid');
    portalGrid.innerHTML = '';
    BIOMES.forEach((b) => {
      const tb = tBiome(b);
      const unlocked = this.cb.isBiomeUnlocked(b);
      const isCurrent = state.currentBiomeId === b.id;
      const card = document.createElement('div');
      card.className = `biome-card ${isCurrent ? 'current' : ''}`;
      card.innerHTML = `
        <div>
          <div class="biome-card-head">
            <h3>${tb.name}</h3>
            <span class="biome-swatch" style="background:${b.swatch}"></span>
          </div>
          <p style="margin-top:6px">${tb.description}</p>
        </div>
        <div>
          <div class="biome-req" style="margin-bottom:8px">
            ${unlocked ? t('portal_attuned', { c: caughtCount, t: pool.length }) : tb.unlockHint}
          </div>
          <button class="wood-action-btn ${unlocked && !isCurrent ? 'accent' : ''}" ${!unlocked || isCurrent ? 'disabled' : ''}>
            ${isCurrent ? t('portal_current') : unlocked ? t('portal_shift', { name: tb.name }) : t('portal_locked')}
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
      const zoneNames = [t('zone_0'), t('zone_1'), t('zone_2'), t('zone_3')];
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
        this.elReelRarity.textContent = `${tRarity(item.rarityId, item.rarityName).toUpperCase()} (${tSizeShort(item.sizeShort)})`;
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
        if (this.elTensionCue) this.elTensionCue.textContent = t('mg_release');
        if (this.elReelTopHint) this.elReelTopHint.textContent = t('mg_hint_release');
        if (this.elReelStatus) this.elReelStatus.textContent = t('mg_thrash');
      } else {
        const needHold = player.reel.fishPos > player.reel.barPos + player.reel.barWidth * 0.5;
        if (this.elTensionCue) {
          this.elTensionCue.textContent = inZone ? t('mg_pull') : (needHold ? t('mg_hold') : t('mg_ease'));
        }
        if (this.elReelTopHint) this.elReelTopHint.textContent = t('mg_hint');
        if (this.elReelStatus) {
          this.elReelStatus.textContent = inZone ? t('mg_reeling') : t('mg_slipping');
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
