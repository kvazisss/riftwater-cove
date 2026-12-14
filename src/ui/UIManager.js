import * as THREE from 'three';
import {
  BIOMES,
  RARITY_TIERS,
  BAIT_TYPES,
  UPGRADE_TRACKS,
  UNIQUE_RODS,
  CRAFTABLE_REELS,
  CRAFTABLE_LINES,
  CRAFTABLE_BAITS,
  DONATE_PACK_ITEMS,
  DONATE_PACK_PRICE_RUB,
  DONATE_PACK_PREVIOUS_PRICE_RUB,
  evaluateCraftRecipe,
  getWorkbenchStatus,
  getUpgradeCost,
} from '../data/gameData.js';
import {
  WINCH_SLOT_DEFS,
  AUTO_ROD_UPGRADES,
  MAX_AUTO_ROD_STARS,
  normalizeWinchSlotState,
  getBiomeWinchCosts,
  getAutoRodUpgradeCost,
  getAutoRodTotalStars,
  getAutoRodCycleSec,
  getAutoRodOfflineSlowdown,
  getAutoRodOfflineCycleSec,
  getAutoRodOfflineMaxHours,
  getAutoRodDoubleCatchChance,
} from '../entities/AutoFisherSystem.js';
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
  tDonatShowcase,
  toggleLang,
  applyDomTranslations,
} from '../i18n.js';

export class UIManager {
  constructor(catalog, callbacks) {
    this.catalog = catalog;
    this.cb = callbacks;
    this.donatePackPrice = null;

    this.catchBannerTimer = 0;
    this.crankAngle = 0;
    this.activeWinchSlotId = 0;
    this.projVec = new THREE.Vector3();
    this.cinemaFX = new CatchCinemaFX();
    this.selectedMarketUid = null;
    this.lockedFishUids = new Set();
    this.manuallyUnlockedFishUids = new Set();
    this.workbenchAutoLockedUids = new Set();
    this._lastShopState = null;
    this.codexTierFilter = 'all';
    this.codexStatusFilter = 'all';
    this.codexOrderDesc = false;
    this.codexSelectedId = null;
    this.rodSourceFilter = 'all';
    this.rodOwnedFilter = 'all';
    document.querySelectorAll('#rods-owned-row [data-rod-owned]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.rodOwnedFilter = btn.getAttribute('data-rod-owned') || 'all';
        document.querySelectorAll('#rods-owned-row [data-rod-owned]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        if (this._lastShopState) this.renderRodsTab(this._lastShopState);
      });
    });
    this.gearCatFilter = 'reel';
    this.wbCatFilter = 'rod';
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
    this.elDay = document.getElementById('hud-day-text');
    this.elGold = document.getElementById('hud-gold-amount');
    this.elCoinIcon = document.getElementById('hud-coin-icon');
    this.elClock = document.getElementById('hud-clock-text');
    this.elWeather = document.getElementById('hud-weather-text');
    this.elBiomeName = document.getElementById('hud-biome-name');
    this.elBiomeDot = document.getElementById('hud-biome-dot');
    this.elKeysCount = document.getElementById('hud-keys-count');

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
    this.modalAutoCatch = document.getElementById('modal-autocatch');
    this.modalQuests = document.getElementById('modal-quests');
    this.modalFisherman = document.getElementById('modal-fisherman');
    this.modalCabinAquarium = document.getElementById('modal-cabin-aquarium');
    this.modalCabinTv = document.getElementById('modal-cabin-tv');
    this.modalCatchOdds = document.getElementById('modal-catch-odds');
    this.modalPortal = document.getElementById('modal-portal');
    this.modalLeaderboard = document.getElementById('modal-leaderboard');
    this.activeLeaderboardTab = 'gold';
    this.modalGuide = document.getElementById('modal-guide');
    this.modalDonatePack = document.getElementById('modal-donate-pack');
    this.btnHudDonate = document.getElementById('btn-hud-donate');
    this.elHudDonateLabel = document.getElementById('hud-donate-label');
    this.modalAdOverlay = document.getElementById('modal-ad-overlay');
    this.btnAdBoost = document.getElementById('btn-ad-boost');
    this.mainMenuOverlay = document.getElementById('main-menu-overlay');
    this.elToastStack = document.getElementById('toast-stack');
    this.elQuestTrackerBox = document.getElementById('hud-quest-tracker');
    this.elQuestTrackerTitle = this.elQuestTrackerBox?.querySelector('.hqt-title') || null;
    this.elQuestTrackerList = document.getElementById('hqt-list');
    this.elQuestTrackerCount = document.getElementById('hqt-count');
    this.elTouchControls = document.getElementById('mobile-touch-controls');
    this.elTouchActionBtn = document.getElementById('touch-action-btn');
    this.elTouchActionLabel = document.getElementById('touch-action-label');
    this.elTouchInteractBtn = document.getElementById('touch-interact-btn');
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

    [
      this.modalShop,
      this.modalWinch,
      this.modalAutoCatch,
      this.modalFisherman,
      this.modalCabinAquarium,
      this.modalCabinTv,
      this.modalCatchOdds,
      this.modalQuests,
      this.modalPortal,
      this.modalLeaderboard,
      this.modalGuide,
      this.modalDonatePack,
    ].forEach((m) => {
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

    document.querySelectorAll('[data-lb-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeLeaderboardTab = btn.getAttribute('data-lb-tab') || 'gold';
        document.querySelectorAll('[data-lb-tab]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        if (this._lastLbState) this.renderLeaderboardModal(this._lastLbState);
      });
    });

    document.getElementById('btn-autocatch-take-all')?.addEventListener('click', () => {
      if (this.cb.onCollectCrateToInventory) this.cb.onCollectCrateToInventory();
    });

    document.getElementById('btn-autocatch-sell-all')?.addEventListener('click', () => {
      if (this.cb.onSellAllCrate) this.cb.onSellAllCrate();
    });

    document.getElementById('btn-autocatch-sell-2x')?.addEventListener('click', () => {
      if (this.cb.onSellAllCrate2xAd) this.cb.onSellAllCrate2xAd();
    });

    this.btnAdBoost?.addEventListener('click', () => {
      if (this.cb.onActivateAdBoost) this.cb.onActivateAdBoost();
    });

    this.btnHudDonate?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openDonateModal(this._lastHudState);
    });

    document.getElementById('btn-donate-action')?.addEventListener('click', () => {
      if (this._lastHudState?.donatePackUnlocked) {
        if (this.cb.onEquipDonatePack) this.cb.onEquipDonatePack();
      } else if (this.cb.onBuyDonatePack) {
        this.cb.onBuyDonatePack();
      }
    });

    document.getElementById('btn-donate-bobber-toggle')?.addEventListener('click', () => {
      if (this.cb.onToggleDonateBobber) this.cb.onToggleDonateBobber();
    });

    document.getElementById('btn-hud-menu')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openMainMenu(this._lastHudState);
    });

    this.btnMusicToggle = document.getElementById('btn-music-toggle');
    this.btnMmMusic = document.getElementById('btn-mm-music');
    this.syncMusicButton = () => {
      const on = this.cb.isMusicEnabled ? Boolean(this.cb.isMusicEnabled()) : true;
      const label = on ? t('hud_music_on') : t('hud_music_off');
      if (this.btnMusicToggle) {
        this.btnMusicToggle.textContent = label;
        this.btnMusicToggle.classList.toggle('is-muted', !on);
      }
      if (this.btnMmMusic) {
        this.btnMmMusic.textContent = label;
        this.btnMmMusic.classList.toggle('is-muted', !on);
      }
    };
    const toggleMusic = (e) => {
      e.stopPropagation();
      if (this.cb.onToggleMusic) this.cb.onToggleMusic();
      this.syncMusicButton();
    };
    this.btnMusicToggle?.addEventListener('click', toggleMusic);
    this.btnMmMusic?.addEventListener('click', toggleMusic);
    this.syncMusicButton();

    const toggleQuestCollapse = (e) => {
      e.stopPropagation();
      this.elQuestTrackerBox?.classList.toggle('is-collapsed');
      const collapsed = this.elQuestTrackerBox?.classList.contains('is-collapsed');
      const btn = document.getElementById('btn-hqt-toggle');
      if (btn) btn.textContent = collapsed ? '▸' : '▾';
    };
    document.getElementById('hqt-head-toggle')?.addEventListener('click', toggleQuestCollapse);

    document.getElementById('btn-autocatch-back-winch')?.addEventListener('click', () => {
      this.openWinchModal(this.activeWinchSlotId ?? 'pier_north');
    });

    // Make floating [E] interact prompt directly tappable on touch/mobile screens
    this.elPrompt?.addEventListener('click', (e) => {
      e.stopPropagation();
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e', bubbles: true }));
    });

    this.marketSortMode = 'rarity-desc';
    const marketSortSelect = document.getElementById('market-sort-select');
    marketSortSelect?.addEventListener('change', () => {
      this.marketSortMode = marketSortSelect.value || 'rarity-desc';
      this.cb.onRefreshModals();
    });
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
    document.getElementById('btn-sell-all-ad')?.addEventListener('click', () => {
      if (this.cb.onSellAll2xAd) this.cb.onSellAll2xAd();
    });
    document.getElementById('btn-salvage-junk')?.addEventListener('click', () => this.cb.onSalvageJunk());

    document.getElementById('btn-scale-lock')?.addEventListener('click', () => {
      if (!this.selectedMarketUid) return;
      if (this.lockedFishUids.has(this.selectedMarketUid)) {
        this.lockedFishUids.delete(this.selectedMarketUid);
        this.workbenchAutoLockedUids.delete(this.selectedMarketUid);
        this.manuallyUnlockedFishUids.add(this.selectedMarketUid);
      } else {
        this.manuallyUnlockedFishUids.delete(this.selectedMarketUid);
        this.lockedFishUids.add(this.selectedMarketUid);
      }
      if (this._lastShopState) this.renderShopAndModals(this._lastShopState);
    });

    const codexTierSelect = document.getElementById('codex-tier-select');
    codexTierSelect?.addEventListener('change', () => {
      const val = codexTierSelect.value;
      this.codexTierFilter = val === 'all' ? 'all' : Number(val);
      if (this._lastShopState) this.renderShopAndModals(this._lastShopState);
    });
    const codexStatusSelect = document.getElementById('codex-status-select');
    codexStatusSelect?.addEventListener('change', () => {
      this.codexStatusFilter = codexStatusSelect.value || 'all';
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

    document.getElementById('btn-mm-donate')?.addEventListener('click', () => {
      this.closeMainMenu();
      this.openDonateModal(this._lastHudState);
    });

    document.getElementById('btn-mm-boost')?.addEventListener('click', () => {
      this.closeMainMenu();
      if (this.cb.onActivateAdBoost) this.cb.onActivateAdBoost();
    });

    document.getElementById('btn-mm-leaderboard')?.addEventListener('click', () => {
      this.closeMainMenu();
      this.openLeaderboardModal(this._lastHudState || this._lastShopState);
    });

    document.getElementById('btn-mm-qa')?.addEventListener('click', () => {
      this.closeMainMenu();
      this.qaDrawer?.classList.remove('hidden');
    });

    this._soundEnabled = true;
    const syncSoundButtons = () => {
      const on = this._soundEnabled !== false;
      const mmBtn = document.getElementById('btn-mm-sound');
      if (mmBtn) mmBtn.textContent = on ? t('mm_sound_on') : t('mm_sound_off');
      if (this.btnSound) this.btnSound.textContent = `SFX: ${on ? 'ON' : 'OFF'}`;
    };
    this._syncSoundButtons = syncSoundButtons;

    document.getElementById('btn-mm-sound')?.addEventListener('click', () => {
      this._soundEnabled = this.cb.onToggleSound ? Boolean(this.cb.onToggleSound()) : !this._soundEnabled;
      syncSoundButtons();
    });

    const handleLangSwitch = () => {
      toggleLang();
      syncSoundButtons();
      if (this.syncMusicButton) this.syncMusicButton();
      if (this._lastHudState) {
        this.refreshHUD(this._lastHudState);
        this.updateMainMenuLabels(this._lastHudState);
        this.renderTutorial(this._lastHudState.tutorialStep ?? 0);
      }
      if (this._oddsContext) this.renderCatchOddsModal(this._oddsContext);
      if ((this._lastShopState || this._lastHudState) && this._fishermanEnvState) {
        this.renderFishermanModal(this._lastShopState || this._lastHudState, this._fishermanEnvState, false);
      }
      if (this._lastLbState && this.modalLeaderboard && !this.modalLeaderboard.classList.contains('hidden')) {
        this.renderLeaderboardModal(this._lastLbState);
      }
      if (this._lastHudState && this.modalCabinAquarium && !this.modalCabinAquarium.classList.contains('hidden')) {
        this.renderCabinAquariumModal(this._lastHudState);
      }
      if (this.modalCabinTv && !this.modalCabinTv.classList.contains('hidden')) {
        this.renderCabinTvChannel(1);
      }
      if (this.cb.onRefreshModals) {
        this.cb.onRefreshModals();
      } else if (this._lastShopState) {
        this.renderShopAndModals(this._lastShopState);
      }
    };

    document.getElementById('btn-mm-lang')?.addEventListener('click', handleLangSwitch);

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
      handleLangSwitch();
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
      this._soundEnabled = this.cb.onToggleSound ? Boolean(this.cb.onToggleSound()) : !this._soundEnabled;
      syncSoundButtons();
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
    this.qaDrawer = document.getElementById('qa-tester-drawer');
    qaToggleBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.qaDrawer?.classList.toggle('hidden');
    });
    document.getElementById('btn-close-qa')?.addEventListener('click', () => {
      this.qaDrawer?.classList.add('hidden');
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
      if (this.qaDrawer && window.innerWidth <= 900) this.qaDrawer.classList.add('hidden');
      if (this.cb.onQaTriggerMinigame) this.cb.onQaTriggerMinigame();
    });
    document.getElementById('btn-qa-fill-chest')?.addEventListener('click', () => {
      this.qaDrawer?.classList.add('hidden');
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
        const enabled = Boolean(this.cb.onToggleSound());
        this._soundEnabled = enabled;
        syncSoundButtons();
        this.showToast(enabled ? t('toast_radio_on') : t('toast_radio_muted'));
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
    this.syncMusicButton?.();
    this.updateDonateHudButton(state || this._lastHudState);
    this.updateAdBoostHUD();
  }

  renderTutorial() {
    if (this._lastHudState) this.renderHudQuestTracker(this._lastHudState);
  }

  isAnyModalOpen() {
    return (
      (this.modalAdOverlay && !this.modalAdOverlay.classList.contains('hidden')) ||
      (this.mainMenuOverlay && !this.mainMenuOverlay.classList.contains('hidden')) ||
      !this.modalShop.classList.contains('hidden') ||
      !this.modalWinch.classList.contains('hidden') ||
      (this.modalAutoCatch && !this.modalAutoCatch.classList.contains('hidden')) ||
      !this.modalQuests.classList.contains('hidden') ||
      (this.modalFisherman && !this.modalFisherman.classList.contains('hidden')) ||
      (this.modalCabinAquarium && !this.modalCabinAquarium.classList.contains('hidden')) ||
      (this.modalCabinTv && !this.modalCabinTv.classList.contains('hidden')) ||
      (this.modalCatchOdds && !this.modalCatchOdds.classList.contains('hidden')) ||
      !this.modalPortal.classList.contains('hidden') ||
      (this.modalLeaderboard && !this.modalLeaderboard.classList.contains('hidden')) ||
      (this.modalDonatePack && !this.modalDonatePack.classList.contains('hidden')) ||
      !this.modalGuide.classList.contains('hidden') ||
      !this.baitPopover.classList.contains('hidden')
    );
  }

  showAdOverlay({ kind = 'rewarded', durationSec = 5, rewardLabel = '' } = {}) {
    if (!this.modalAdOverlay) return Promise.resolve(true);
    const titleEl = document.getElementById('ad-modal-title');
    const rewardEl = document.getElementById('ad-reward-pill');
    const descEl = document.getElementById('ad-desc-text');
    const fillEl = document.getElementById('ad-progress-fill');
    const confirmBtn = document.getElementById('btn-ad-confirm');
    const cancelBtn = document.getElementById('btn-ad-cancel');

    const totalSec = Math.max(1, Number(durationSec) || (kind === 'interstitial' ? 3 : 5));
    const isRewarded = kind === 'rewarded';
    const rewardText = rewardLabel || t('ad_reward_boost');

    if (titleEl) {
      titleEl.textContent = isRewarded ? t('ad_title_rewarded') : t('ad_title_interstitial');
    }
    const tagEl = document.getElementById('ad-banner-tag');
    if (tagEl) {
      tagEl.textContent = t('ad_banner_tag');
    }
    if (rewardEl) {
      rewardEl.textContent = isRewarded ? rewardText : t('mm_title');
    }
    if (fillEl) fillEl.style.width = '0%';
    if (cancelBtn) {
      cancelBtn.title = isRewarded ? t('ad_cancel_btn') : t('ad_skip_btn');
      cancelBtn.classList.toggle('hidden', !isRewarded);
    }

    this.modalAdOverlay.classList.remove('hidden');

    return new Promise((resolve) => {
      let remaining = totalSec;
      let settled = false;

      const updateUi = () => {
        if (descEl) {
          descEl.textContent = isRewarded
            ? t('ad_desc_rewarded', { r: rewardText, s: remaining })
            : t('ad_desc_interstitial', { s: remaining });
        }
        if (fillEl) {
          const pct = Math.min(100, Math.round(((totalSec - remaining) / totalSec) * 100));
          fillEl.style.width = `${pct}%`;
        }
        if (confirmBtn) {
          if (remaining > 0) {
            confirmBtn.disabled = true;
            confirmBtn.textContent = t('ad_wait_btn', { s: remaining });
          } else {
            confirmBtn.disabled = false;
            confirmBtn.textContent = isRewarded ? t('ad_claim_btn') : t('ad_skip_btn');
          }
        }
      };

      const cleanup = () => {
        clearInterval(iv);
        confirmBtn?.removeEventListener('click', onConfirm);
        cancelBtn?.removeEventListener('click', onCancel);
        this.modalAdOverlay?.classList.add('hidden');
      };

      const finish = (ok) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(ok);
      };

      const onConfirm = () => {
        if (remaining > 0) return;
        finish(true);
      };

      const onCancel = () => {
        finish(!isRewarded);
      };

      confirmBtn?.addEventListener('click', onConfirm);
      cancelBtn?.addEventListener('click', onCancel);
      updateUi();

      const iv = setInterval(() => {
        remaining = Math.max(0, remaining - 1);
        updateUi();
        if (remaining <= 0) {
          clearInterval(iv);
        }
      }, 1000);
    });
  }

  closeAllModals() {
    this.modalShop.classList.add('hidden');
    this.modalWinch.classList.add('hidden');
    this.modalAutoCatch?.classList.add('hidden');
    this.modalQuests.classList.add('hidden');
    this.modalFisherman?.classList.add('hidden');
    this.modalCabinAquarium?.classList.add('hidden');
    this.modalCabinTv?.classList.add('hidden');
    this.modalCatchOdds?.classList.add('hidden');
    this.modalPortal.classList.add('hidden');
    this.modalLeaderboard?.classList.add('hidden');
    this.modalDonatePack?.classList.add('hidden');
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

  openAutoCatchModal(state, items = [], maxCap = 15) {
    this.closeAllModals();
    this.renderAutoCatchModal(state, items, maxCap);
    this.modalAutoCatch?.classList.remove('hidden');
  }

  renderAutoCatchModal(state, items = [], maxCap = 15) {
    if (!this.modalAutoCatch) return;
    const grid = document.getElementById('autocatch-grid');
    const summaryEl = document.getElementById('autocatch-summary-text');
    const takeBtn = document.getElementById('btn-autocatch-take-all');
    const sellBtn = document.getElementById('btn-autocatch-sell-all');
    if (!grid) return;

    const pool = this.catalog?.lootCatalog || [];
    const totalGold = items.reduce((s, it) => s + (Number(it.goldValue) || 0), 0);
    const totalWeight = items.reduce((s, it) => s + (Number(it.weightKg) || 0), 0);

    if (summaryEl) {
      summaryEl.textContent = t('autocatch_summary', {
        c: items.length,
        max: maxCap,
        g: totalGold.toLocaleString(),
        w: totalWeight.toFixed(1),
      });
    }
    if (takeBtn) {
      takeBtn.disabled = items.length === 0;
      takeBtn.textContent = t('autocatch_take_all');
    }
    if (sellBtn) {
      sellBtn.disabled = items.length === 0;
      sellBtn.textContent = t('autocatch_sell_all', { g: totalGold.toLocaleString() });
    }
    const sell2xBtn = document.getElementById('btn-autocatch-sell-2x');
    if (sell2xBtn) {
      sell2xBtn.disabled = items.length === 0;
      sell2xBtn.textContent = t('ad_autocatch_sell_2x', { g: (totalGold * 2).toLocaleString() });
    }

    grid.innerHTML = '';
    if (items.length === 0) {
      grid.innerHTML = `<div class="autocatch-empty-state">${t('autocatch_empty')}</div>`;
      return;
    }

    const sorted = [...items].sort((a, b) => (b.rarityIndex - a.rarityIndex) || (b.goldValue - a.goldValue));
    sorted.forEach((item) => {
      const catalogEntry =
        pool.find((p) => p.id === item.itemId && (!item.name || p.name === item.name)) ||
        (item.name ? pool.find((p) => p.name === item.name) : null) ||
        pool.find((p) => p.id === item.itemId) ||
        pool[0];
      const sprUrl = item.sprite?.dataUrl || catalogEntry?.sprite?.dataUrl || '';
      const rIdx = item.rarityIndex ?? catalogEntry?.rarityIndex ?? 0;
      const rColor = item.rarityColor || catalogEntry?.rarityColor || RARITY_TIERS[rIdx]?.color || '#6ba6be';
      const rName = item.rarityName || catalogEntry?.rarityName || RARITY_TIERS[rIdx]?.name || 'COMMON';
      const isRareGlow = rIdx >= 3;
      const isLegendGlow = rIdx >= 5;
      const locName = tItemName(item.name || 'Unknown Catch');
      const locSizeTag = item.sizeShort ? `[${tSizeShort(item.sizeShort)}] ` : '';

      const card = document.createElement('div');
      card.className = `ice-catch-card autocatch-fish-card ${isLegendGlow ? 'card-cosmic is-legend-glow' : ''} ${isRareGlow ? 'is-rare-glow' : ''}`.trim();
      card.dataset.rarity = item.rarityId || RARITY_TIERS[rIdx]?.id || 'common';
      card.style.setProperty('--card-accent', rColor);
      card.innerHTML = `
        <div class="ice-card-top">
          <span class="ice-tier-pill">${tRarity(item.rarityId, rName).toUpperCase()}</span>
        </div>
        <div class="ice-card-icon-wrap">
          <img class="ice-card-sprite" src="${sprUrl}" alt="" />
        </div>
        <div class="ice-card-name" title="${locName}">${locSizeTag}${locName}</div>
        <div class="ice-card-footer">
          <span class="ice-card-weight">${Number(item.weightKg || 0).toFixed(2)} ${t('unit_kg')}</span>
          <span class="ice-paper-tag">+${(item.goldValue ?? 0).toLocaleString()} ${t('unit_gold')}</span>
        </div>
      `;
      grid.appendChild(card);
    });
  }

  openLeaderboardModal(state) {
    this.closeAllModals();
    this.renderLeaderboardModal(state);
    this.modalLeaderboard?.classList.remove('hidden');
  }

  async renderLeaderboardModal(state) {
    if (!this.modalLeaderboard || !state) return;
    this._lastLbState = state;
    const mode = this.activeLeaderboardTab === 'collection' ? 'collection' : 'gold';
    document.querySelectorAll('[data-lb-tab]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-lb-tab') === mode);
    });

    const playerName = (state.playerName || t('lb_default_nick')).trim() || t('lb_default_nick');
    const nameInput = document.getElementById('lb-player-name-input');
    if (nameInput && document.activeElement !== nameInput) {
      nameInput.value = playerName;
    }

    const totalGold = Math.max(state.gold || 0, state.totalGoldEarned || 0);
    const speciesCount = Object.keys(state.caughtSpecies || {}).length;
    const totalSpeciesPool = (this.catalog?.lootCatalog?.length || 158);

    // Seeded harbor & Pikabu community rivals (replaced/merged seamlessly if window.RIFTWATER_LEADERBOARD_API is configured!)
    let entries = [
      { name: 'Капитан_Краб',   gold: 540000, species: 132, isMe: false },
      { name: 'Щукарь_49.5',    gold: 215000, species: 118, isMe: false },
      { name: 'Старый_Барнаби', gold: 98500,  species: 141, isMe: false },
      { name: 'Рыбак_с_Пикабу', gold: 42000,  species: 74,  isMe: false },
      { name: 'Сом_Глубинный',  gold: 18500,  species: 56,  isMe: false },
      { name: 'Карась_Мастер',  gold: 6400,   species: 29,  isMe: false },
      { name: 'Ёрш_Новичок',    gold: 1200,   species: 11,  isMe: false },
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
    if (mode === 'collection') {
      entries.sort((a, b) => (b.species - a.species) || (b.gold - a.gold));
    } else {
      entries.sort((a, b) => (b.gold - a.gold) || (b.species - a.species));
    }

    const myRank = entries.findIndex((e) => e.isMe) + 1;
    const summaryEl = document.getElementById('lb-my-summary');
    if (summaryEl) {
      if (mode === 'collection') {
        const pct = Math.min(100, Math.round((speciesCount / Math.max(1, totalSpeciesPool)) * 100));
        summaryEl.textContent = t('lb_my_collection_summary', {
          rank: myRank,
          c: speciesCount,
          total: totalSpeciesPool,
          pct,
        });
      } else {
        summaryEl.textContent = t('lb_my_summary', {
          rank: myRank,
          gold: totalGold.toLocaleString(),
        });
      }
    }

    const footerEl = document.getElementById('lb-footer-note');
    if (footerEl) {
      footerEl.textContent = mode === 'collection' ? t('lb_footer_collection') : t('lb_footer_note');
    }

    const wrap = document.getElementById('lb-table-wrap');
    if (wrap) {
      wrap.innerHTML = `
        <div class="lb-row is-head ${mode === 'collection' ? 'mode-collection' : 'mode-gold'}">
          <span class="lb-rank">#</span>
          <span>${t('lb_col_angler')}</span>
          <span class="lb-gold">${t('lb_col_gold')}</span>
          <span class="lb-species">${t('lb_col_species')}</span>
        </div>
      `;
      const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
      entries.slice(0, 12).forEach((row, idx) => {
        const rank = idx + 1;
        const pct = Math.min(100, Math.round((row.species / Math.max(1, totalSpeciesPool)) * 100));
        const div = document.createElement('div');
        div.className = `lb-row${row.isMe ? ' is-me' : ''} ${mode === 'collection' ? 'mode-collection' : 'mode-gold'}`;
        const rankCls = rank === 1 ? 'top-1' : rank === 2 ? 'top-2' : rank === 3 ? 'top-3' : '';
        div.innerHTML = `
          <span class="lb-rank ${rankCls}">#${rank}</span>
          <span>${esc(row.name)}${row.isMe ? ` (${t('lb_you')})` : ''}</span>
          <span class="lb-gold">${row.gold.toLocaleString()} ${t('unit_gold')}</span>
          <span class="lb-species">
            <span class="lb-species-val">${row.species}/${totalSpeciesPool}</span>
            ${mode === 'collection' ? `<span class="lb-species-bar"><i style="width:${pct}%"></i></span>` : ''}
          </span>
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
    // Strictly lock Catch Odds Signpost to the player's current biome only!
    const selectedBiomeId = state.currentBiomeId || 'peninsula';
    this._oddsBiomeId = selectedBiomeId;
    const selectedBiome = BIOMES.find((b) => b.id === selectedBiomeId) || BIOMES[0];

    const titleEl = document.getElementById('odds-modal-title');
    if (titleEl) {
      titleEl.textContent = `${t('odds_title')} · ${tBiome(selectedBiome).name}`;
    }
    if (biomeTabsEl) {
      biomeTabsEl.innerHTML = '';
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
              <span class="odds-fish-tier" style="background:${tier.color};color:#ffffff">${tRarity(tier.id, tier.name)}</span>
              <span class="odds-fish-hint">${depthHint}</span>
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

    grid.innerHTML = '';
    if (discovered.length === 0) {
      grid.innerHTML = `<div class="empty-state-box">${t('aq_empty_hint')}</div>`;
      return;
    }
    discovered.forEach((f) => {
      const inTank = tankIds.includes(f.id);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `aq-fish-card${inTank ? ' in-tank' : ''}`;
      const imgUrl = f.sprite?.dataUrl || (f.sprite?.canvas ? f.sprite.canvas.toDataURL() : '');
      card.innerHTML = `
        <img src="${imgUrl}" alt="${tItemName(f.name)}" />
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

    // Pick 3 deterministic-per-weather/day recommended fish species NATIVE TO THE CURRENT BIOME
    const tipWrap = document.getElementById('fisherman-tip-fish');
    if (tipWrap) {
      tipWrap.innerHTML = '';
      const curBiome = state.currentBiomeId || 'peninsula';
      const biomeFish = (this.catalog?.lootCatalog || []).filter(
        (it) => it.category === 'fish' && it.biomeId === curBiome
      );
      let pool = biomeFish.filter((it) => targetTiers.includes(it.rarityIndex));
      if (pool.length === 0) pool = biomeFish;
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
    const tutStep = state.tutorialStep ?? 0;
    const inTutorial = tutStep >= 0 && tutStep < 4;

    if (inTutorial) {
      const cur = tutStep + 1;
      const pct = Math.round((tutStep / 4) * 100);
      if (this.elQuestTrackerTitle) {
        this.elQuestTrackerTitle.textContent = t('tut_header');
      }
      if (this.elQuestTrackerCount) {
        this.elQuestTrackerCount.textContent = `${cur}/4`;
      }
      this.elQuestTrackerList.innerHTML = '';
      const row = document.createElement('div');
      row.className = 'hqt-item';
      row.innerHTML = `
        <div class="hqt-item-top">
          <span class="hqt-item-name">${t(`tut_step_${cur}_title`)}</span>
        </div>
        <div class="hqt-item-desc">${t(`tut_step_${cur}_body`)}</div>
        <div class="hqt-bar"><div class="hqt-bar-fill" style="width:${pct}%"></div></div>
      `;
      this.elQuestTrackerList.appendChild(row);
      return;
    }

    if (this.elQuestTrackerTitle) {
      this.elQuestTrackerTitle.textContent = t('active_quests');
    }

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

  triggerRetroFlash(rarityIndex) {
    const el = document.getElementById('retro-flash-overlay');
    if (!el || rarityIndex < 3) return;
    el.classList.remove('hidden', 'flash-mid', 'flash-boss');
    void el.offsetWidth; // restart stepped CSS animation cleanly
    el.classList.add(rarityIndex >= 5 ? 'flash-boss' : 'flash-mid');
    setTimeout(() => el.classList.add('hidden'), 500);
  }

  showCatchBanner(item) {
    this.elCatchImg.src = item.sprite.dataUrl;
    this.elCatchSize.textContent = tSizeShort(item.sizeShort);
    const starStr = item.stars > 0 ? ' ' + '★'.repeat(Math.min(6, item.stars)) : '';
    this.elCatchStars.textContent = `${tRarity(item.rarityId, item.rarityName).toUpperCase()}${starStr}`;
    this.elCatchStars.style.color = '';
    this.elCatchName.textContent = tItemName(item.name);
    this.elCatchWeight.textContent = `${item.weightKg} ${t('unit_kg')}`;
    this.elCatchGold.textContent =
      item.artifactRole === 'map' ? t('catch_map') :
      `+${item.goldValue} ${t('unit_gold')}`;

    const rIdx = item.rarityIndex || 0;
    const tierClass =
      rIdx >= 6 ? 'tier-legendary' :
      rIdx === 5 ? 'tier-mythic' :
      rIdx === 4 ? 'tier-epic' :
      rIdx === 3 ? 'tier-rare' :
      rIdx === 2 ? 'tier-uncommon' :
      'tier-common';

    const marqueeTitle =
      rIdx >= 6 ? t('marquee_legendary') :
      rIdx === 5 ? t('marquee_mythic') :
      rIdx === 4 ? t('marquee_epic') :
      rIdx === 3 ? t('marquee_rare') :
      rIdx === 2 ? t('marquee_uncommon') :
      t('marquee_common');

    const editionClass =
      rIdx >= 6 ? 'edition-polychrome' :
      rIdx === 5 ? 'edition-negative' :
      rIdx === 4 ? 'edition-holo' :
      rIdx === 3 ? 'edition-foil' :
      '';

    const editionLabel =
      rIdx >= 6 ? t('ed_polychrome') :
      rIdx === 5 ? t('ed_negative') :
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
        c2.textContent = item.sizeShort === 'ROYAL'
          ? `×2.9 ${tSizeShort('ROYAL')}!`
          : `×1.75 ${tSizeShort('GIANT')}!`;
        c2.style.animationDelay = '0.08s';
        elChips.appendChild(c2);
      }
      if (item.goldValue > 0 && !item.artifactRole) {
        const c3 = document.createElement('span');
        c3.className = 'balatro-chip chip-gold';
        c3.textContent = `+${item.goldValue.toLocaleString()} ${t('unit_gold')}`;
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
    if (rIdx >= 4 && this.cinemaFX) {
      this.cinemaFX.trigger(item);
    }
    this.catchBannerTimer = rIdx >= 4 ? 4.0 : 3.4;
  }

  getBaitIconUrl(baitIndex) {
    const tackleIds = ['worm', 'grub', 'spinner', 'deep_lure', 'star_bait', 'donat_lure', 'donat_bait'];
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
      const rds = this.catalog?.rods || {};
      const allRods = [
        rds.rod_01_driftwood, rds.rod_02_bamboo, rds.rod_03_fiberglass, rds.rod_04_brass, rds.rod_10_void,
        rds.rod_17_celestial, rds.rod_18_chrono, rds.rod_19_eldritch, rds.rod_20_singularity,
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

    const ledgerBar = document.querySelector('#hud-top-left .hud-ledger-bar');
    const wl = String(weatherLabel || '').toLowerCase();
    const isNightPhase = phaseName === 'night' || wl.includes('night');
    const isSunsetPhase = !isNightPhase && (phaseName === 'sunset' || wl.includes('sunset'));
    const isDawnPhase = !isNightPhase && !isSunsetPhase && (phaseName === 'dawn' || wl.includes('dawn'));
    const isDayPhase = !isNightPhase && !isSunsetPhase && !isDawnPhase;
    const isRainWeather = wl.includes('rain') || wl.includes('storm');

    if (ledgerBar) {
      ledgerBar.classList.toggle('phase-day', isDayPhase);
      ledgerBar.classList.toggle('phase-dawn', isDawnPhase);
      ledgerBar.classList.toggle('phase-sunset', isSunsetPhase);
      ledgerBar.classList.toggle('phase-dusk', isSunsetPhase || isDawnPhase);
      ledgerBar.classList.toggle('phase-night', isNightPhase);
      ledgerBar.classList.toggle('weather-rain', isRainWeather);
    }

    const elWeatherIcon = document.getElementById('hud-weather-icon');
    const ex = this.catalog?.extra || {};
    if (elWeatherIcon && ex.weather_sun) {
      let icon = ex.weather_sun;
      if (wl.includes('storm') && ex.weather_storm) icon = ex.weather_storm;
      else if (wl.includes('rain') && ex.weather_rain) icon = ex.weather_rain;
      else if (isNightPhase && ex.weather_night) icon = ex.weather_night;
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
      const isRareSlot = sl.isItem && sl.rarityIndex >= 3;
      const isLegendSlot = sl.isItem && sl.rarityIndex >= 5;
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

  updateComboHUD(streak = 0, mult = 1.0, meta = {}) {
    const root = document.getElementById('hud-combo-widget');
    const plate = document.getElementById('hud-combo-plate');
    const elMult = document.getElementById('hud-combo-mult');
    const elPop = document.getElementById('hud-combo-pop');
    if (!root || !plate || !elMult) return;

    const isRu = t('tab_sell') === 'Рынок';
    if (meta.broken || streak <= 0) {
      if (meta.broken && !root.classList.contains('hidden')) {
        plate.classList.add('is-broken');
        clearTimeout(this._comboHideTimer);
        this._comboHideTimer = setTimeout(() => {
          plate.classList.remove('is-broken');
          root.classList.add('hidden');
        }, 620);
      } else {
        root.classList.add('hidden');
      }
      return;
    }

    clearTimeout(this._comboHideTimer);
    plate.classList.remove('is-broken');
    root.classList.remove('hidden');

    elMult.textContent = `x ${mult.toFixed(1)}`;

    plate.classList.remove('tier-warm', 'tier-hot', 'tier-fire', 'tier-cosmic');
    if (mult >= 3.0) plate.classList.add('tier-cosmic');
    else if (mult >= 2.0) plate.classList.add('tier-fire');
    else if (mult >= 1.5) plate.classList.add('tier-hot');
    else plate.classList.add('tier-warm');

    if (!meta.decayed) {
      plate.classList.remove('is-punch');
      void plate.offsetWidth;
      plate.classList.add('is-punch');

      if (elPop) {
        const popMsg = meta.gotBonusCatch
          ? (isRu ? `+1 РЫБА!` : `+1 FISH!`)
          : `+${(meta.delta || 0.1).toFixed(1)}×`;
        elPop.textContent = popMsg;
        elPop.classList.remove('is-popping');
        void elPop.offsetWidth;
        elPop.classList.add('is-popping');
      }
    }
  }

  updateComboTimerBar(ratio = 1.0, isPaused = false) {
    const bar = document.getElementById('hud-combo-timer');
    const fill = document.getElementById('hud-combo-timer-fill');
    if (!bar || !fill) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    fill.style.width = `${Math.round(clamped * 100)}%`;
    bar.classList.toggle('is-paused', Boolean(isPaused));
    bar.classList.toggle('is-low', !isPaused && clamped < 0.28);
  }

  refreshHUD(state, autoSystem) {
    if (!this.catalog?.loaded || !state) return;
    this._lastHudState = state;
    const s3 = this.catalog.sheet3;

    if (this.elGold) this.elGold.textContent = state.gold.toLocaleString();
    const coinSpr = state.gold >= 500 ? s3.ui.coin10 : state.gold >= 150 ? s3.ui.coin5 : s3.ui.coin1;
    if (coinSpr && this.elCoinIcon) this.elCoinIcon.src = coinSpr.dataUrl;

    if (this.elKeysCount) this.elKeysCount.textContent = `${state.keys || 0}`;

    const biome = BIOMES.find((b) => b.id === state.currentBiomeId) || BIOMES[0];
    if (this.elBiomeName) this.elBiomeName.textContent = tBiome(biome).name;
    if (this.elBiomeDot) this.elBiomeDot.style.background = biome.swatch;

    this.renderHudQuestTracker(state);
    this.renderHudStatsWidget(state);
    this.renderHotbar(state);
    this.updateAdBoostHUD();
    this.updateDonateHudButton(state);
    if (this.modalDonatePack && !this.modalDonatePack.classList.contains('hidden')) {
      this.renderDonateModal(state);
    }
  }

  updateDonateHudButton(state) {
    const owned = Boolean(state?.donatePackUnlocked);
    const txt = owned ? t('donat_hud_owned') : t('donat_hud_btn');
    if (this.btnHudDonate) {
      this.btnHudDonate.classList.toggle('is-owned', owned);
    }
    if (this.elHudDonateLabel) {
      this.elHudDonateLabel.textContent = txt;
    }
    const mmDonateBtn = document.getElementById('btn-mm-donate');
    const mmDonateLbl = document.getElementById('mm-donate-label');
    if (mmDonateBtn) mmDonateBtn.classList.toggle('is-owned', owned);
    if (mmDonateLbl) mmDonateLbl.textContent = txt;
  }

  async openDonateModal(state) {
    this.closeAllModals();
    const useState = state || this._lastHudState;
    this.donatePackPrice = null;
    if (useState) this.renderDonateModal(useState);
    this.modalDonatePack?.classList.remove('hidden');

    if (!useState?.donatePackUnlocked) {
      const request = this.cb.getDonatePackPrice();
      this.donatePackPriceRequest = request;
      const price = await request;
      if (this.donatePackPriceRequest !== request) return;
      this.donatePackPrice = price;
      if (this.modalDonatePack && !this.modalDonatePack.classList.contains('hidden')) {
        this.renderDonateModal(this._lastHudState || useState);
      }
    }
  }

  renderDonateModal(state) {
    if (!this.modalDonatePack || !state) return;
    const owned = Boolean(state.donatePackUnlocked);
    const grid = document.getElementById('donate-items-grid');
    const priceBadge = document.getElementById('donate-price-badge');
    const discount = document.getElementById('donate-discount');
    const actionBtn = document.getElementById('btn-donate-action');
    const bobberBtn = document.getElementById('btn-donate-bobber-toggle');

    const priceInRubles = this.donatePackPrice === null ? null : this.donatePackPrice / 100;
    const price = priceInRubles === null ? null : `${priceInRubles.toLocaleString('ru-RU')} ₽`;
    if (discount) {
      discount.hidden = owned || priceInRubles !== DONATE_PACK_PRICE_RUB;
      discount.querySelector('del').textContent = `${DONATE_PACK_PREVIOUS_PRICE_RUB} ₽`;
    }
    if (priceBadge) {
      priceBadge.textContent = owned ? t('donat_owned_badge') : price || t('donat_permanent_badge');
      priceBadge.classList.toggle('is-owned', owned);
    }

    const allEquipped =
      owned &&
      state.equippedRodId === 'rod_21_imperial_leviathan' &&
      state.equippedReelId === 'reel_6_royal_dragon' &&
      state.equippedLineId === 'line_6_enchanted_aether' &&
      (state.selectedBaitId === 'donat_lure' || state.selectedBaitId === 'donat_bait');

    if (actionBtn) {
      actionBtn.disabled = allEquipped;
      if (owned) {
        actionBtn.textContent = t(allEquipped ? 'donat_all_equipped_btn' : 'donat_equip_all_btn');
      } else {
        actionBtn.textContent = price ? t('donat_buy_price_btn', { price }) : t('donat_buy_btn');
      }
    }

    if (bobberBtn) {
      bobberBtn.classList.toggle('hidden', !owned);
      const bobOn = state.useDonatBobber !== false;
      bobberBtn.textContent = bobOn ? t('donat_bobber_on') : t('donat_bobber_off');
    }

    if (grid) {
      grid.innerHTML = '';
      DONATE_PACK_ITEMS.forEach((it) => {
        const info = tDonatShowcase(it.key);
        const iconUrl = this.catalog?.donat?.[it.key]?.dataUrl || `./assets/donat/${it.key}.png?v=1`;
        const isEq =
          owned && (
            (it.equipCategory === 'rod' && state.equippedRodId === it.equipId) ||
            (it.equipCategory === 'reel' && state.equippedReelId === it.equipId) ||
            (it.equipCategory === 'line' && state.equippedLineId === it.equipId) ||
            (it.equipCategory === 'bait' && state.selectedBaitId === it.equipId) ||
            (it.equipCategory === 'bobber' && state.useDonatBobber !== false) ||
            it.equipCategory === 'passive'
          );

        const card = document.createElement('div');
        card.className = `donate-item-card ${isEq ? 'is-equipped' : ''}`.trim();
        card.innerHTML = `
          <div class="donate-item-thumb">
            <img src="${iconUrl}" alt="${info.name}" />
          </div>
          <div class="donate-item-title">${info.name}</div>
          <div class="donate-item-sub">${info.sub}</div>
          <div class="donate-item-stats">${info.stats}</div>
        `;
        if (owned && (it.equipCategory === 'rod' || it.equipCategory === 'reel' || it.equipCategory === 'line' || it.equipCategory === 'bait')) {
          card.style.cursor = 'pointer';
          card.addEventListener('click', () => {
            if (it.equipCategory === 'rod') {
              this.cb.onBuyOrEquipRod?.(it.equipId);
            } else {
              this.cb.onCraftOrEquipGear?.(it.equipCategory, it.equipId);
            }
            this.renderDonateModal(this._lastHudState || state);
          });
        } else if (owned && it.equipCategory === 'bobber') {
          card.style.cursor = 'pointer';
          card.addEventListener('click', () => {
            this.cb.onToggleDonateBobber?.();
          });
        }
        grid.appendChild(card);
      });
    }
  }

  updateAdBoostHUD() {
    if (!this.cb.getAdBoostRemainingSec) return;
    const remSec = Math.max(0, Number(this.cb.getAdBoostRemainingSec()) || 0);
    const mmBoostBtn = document.getElementById('btn-mm-boost');
    const applyState = (btn) => {
      if (!btn) return;
      if (remSec > 0) {
        const mm = String(Math.floor(remSec / 60)).padStart(2, '0');
        const ss = String(remSec % 60).padStart(2, '0');
        btn.classList.add('is-active');
        btn.textContent = t('ad_boost_active', { t: `${mm}:${ss}` });
      } else {
        btn.classList.remove('is-active');
        btn.textContent = t('ad_boost_btn');
      }
    };
    applyState(this.btnAdBoost);
    applyState(mmBoostBtn);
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

    const catalogEntry =
      pool.find((p) => p.id === item.itemId && (!item.name || p.name === item.name)) ||
      (item.name ? pool.find((p) => p.name === item.name) : null) ||
      pool.find((p) => p.id === item.itemId) ||
      pool[0];
    const sprUrl = item.sprite?.dataUrl || catalogEntry?.sprite?.dataUrl || '';
    const rIdx = item.rarityIndex ?? catalogEntry?.rarityIndex ?? 0;
    const rColor = item.rarityColor || catalogEntry?.rarityColor || RARITY_TIERS[rIdx]?.color || '#6ba6be';
    const isRareGlow = rIdx >= 3;
    const isLegendGlow = rIdx >= 5;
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
    if (sizeEl) sizeEl.textContent = '';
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
      sellBtn.textContent = isLocked ? t('scale_locked') : t('scale_sell');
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
    const elRank = document.getElementById('codex-rank-badge');
    const isRu = t('tab_sell') === 'Рынок';
    if (elRank) {
      const rankLabel =
        pct >= 95 ? (isRu ? '★ Легенда бухты' : '★ Cove Legend') :
        pct >= 75 ? (isRu ? '★ Мастер глубин' : '★ Master Angler') :
        pct >= 50 ? (isRu ? '★ Опытный рыбак' : '★ Veteran Angler') :
        pct >= 25 ? (isRu ? '★ Бывалый' : '★ Tide Explorer') :
        (isRu ? '★ Новичок' : '★ Rookie');
      elRank.textContent = rankLabel;
    }

    // Ordered tier indices
    const tierIndices = Array.from(buckets.keys()).sort((a, b) => (this.codexOrderDesc ? b - a : a - b));

    // Populate Compact Rarity Filter Dropdown
    const tierSelect = document.getElementById('codex-tier-select');
    if (tierSelect) {
      tierSelect.innerHTML = '';
      const allOpt = document.createElement('option');
      allOpt.value = 'all';
      allOpt.textContent = `${t('codex_all_classes')} (${discoveredTotal}/${totalSpecies})`;
      tierSelect.appendChild(allOpt);

      const ascIndices = Array.from(buckets.keys()).sort((a, b) => a - b);
      ascIndices.forEach((rIdx) => {
        const list = buckets.get(rIdx) || [];
        const tier = RARITY_TIERS[rIdx] || { name: 'Common', color: '#8d99ae', stars: 1 };
        const caughtInTier = list.filter((e) => Boolean(caughtMap[e.id])).length;
        const opt = document.createElement('option');
        opt.value = String(rIdx);
        opt.textContent = `${tRarity(tier.id, tier.name)} (${caughtInTier}/${list.length})`;
        tierSelect.appendChild(opt);
      });
      tierSelect.value = this.codexTierFilter === 'all' ? 'all' : String(this.codexTierFilter);
    }

    const statusSelect = document.getElementById('codex-status-select');
    if (statusSelect) {
      statusSelect.value = this.codexStatusFilter || 'all';
    }

    // Update Permanent Right-Page Trophy Inspector (Auto-select first discovered fish if none selected)
    const spotEl = document.getElementById('codex-spotlight');
    if (!this.codexSelectedId) {
      const firstCaught = pool.find((p) => Boolean(caughtMap[p.id]));
      this.codexSelectedId = (firstCaught || pool[0])?.id || null;
    }
    const selectedEntry = this.codexSelectedId ? pool.find((p) => p.id === this.codexSelectedId) : null;
    if (spotEl && selectedEntry) {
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
      const isCosmic = rIdx >= 6;
      const starsStr = (tier.stars || 0) > 0 ? '★'.repeat(Math.min(6, tier.stars)) : '·';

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
      chaptersRoot.innerHTML = `<div class="empty-state-box">${t('codex_empty')}</div>`;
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

      let bottomLeftHtml = `<span class="rod-hint">${t('upg_lvl_prefix', { lvl: item.tier, max: 5 })}</span>`;
      let actionHtml = '';
      let canClick = false;

      if (isEquipped) {
        actionHtml = `<button type="button" class="wood-action-btn" disabled>${t('gear_equipped_btn')}</button>`;
      } else if (isOwned) {
        canClick = true;
        actionHtml = `<button type="button" class="wood-action-btn accent">${t('gear_equip_btn')}</button>`;
      } else if (item.source === 'donate') {
        bottomLeftHtml = `<span class="rod-hint">${t('donat_permanent_badge')}</span>`;
        canClick = true;
        actionHtml = `<button type="button" class="wood-action-btn accent">${t('donat_open_pack_btn')}</button>`;
      } else {
        const ev = evaluateCraftRecipe(state, item.recipe);
        bottomLeftHtml = this.buildRecipeChipsHtml(state, item.recipe);
        canClick = true;
        actionHtml = `<button type="button" class="wood-action-btn ${ev.canCraft ? 'accent' : ''}">${t('wb_go_workbench')}</button>`;
      }

      const badgeLabel = item.source === 'donate' ? t('rod_src_donate') : `T${item.tier}`;
      const badgeCls = item.source === 'donate' ? 'src-donate' : 'src-shop';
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
              <span class="rod-source-badge ${badgeCls}">${badgeLabel}</span>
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
          } else if (item.source === 'donate') {
            this.openDonateModal(state);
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
    const ownedFilter = this.rodOwnedFilter || 'all';
    const visibleRods = UNIQUE_RODS
      .filter((r) => {
        const isOwned = unlocked.includes(r.id);
        if (ownedFilter === 'owned') return isOwned;
        if (ownedFilter === 'locked') return !isOwned;
        return true;
      })
      .slice()
      .sort((a, b) => {
        const rankA = equippedId === a.id ? 0 : unlocked.includes(a.id) ? 1 : 2;
        const rankB = equippedId === b.id ? 0 : unlocked.includes(b.id) ? 1 : 2;
        return rankA - rankB;
      });

    visibleRods.forEach((rod) => {
      const isOwned = unlocked.includes(rod.id);
      const isEquipped = equippedId === rod.id;
      const rodText = tRod(rod);
      const bonuses = tRodBonuses(rod.bonuses);
      const sprUrl = this.catalog.rods?.[rod.id]?.dataUrl || (rod.donatKey ? `./assets/donat/${rod.donatKey}.png` : `./assets/rods/${rod.id}.png`);

      const srcBadgeKey =
        rod.source === 'shop' ? 'rod_src_shop' :
        rod.source === 'bestiary' ? 'rod_src_bestiary' :
        rod.source === 'npc' ? 'rod_src_npc' :
        rod.source === 'donate' ? 'rod_src_donate' :
        'rod_src_drop';
      const srcClass = `src-${rod.source}`;

      let actionHtml = '';
      let bottomLeftHtml = `<span class="rod-hint">${rodText.hint}</span>`;
      if (isEquipped) {
        actionHtml = `<button type="button" class="wood-action-btn" disabled>${t('rod_equipped')}</button>`;
      } else if (isOwned) {
        actionHtml = `<button type="button" class="wood-action-btn accent">${t('rod_equip')}</button>`;
      } else if (rod.source === 'donate') {
        actionHtml = `<button type="button" class="wood-action-btn accent">${t('donat_open_pack_btn')}</button>`;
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
      if (btn && !btn.disabled && (isOwned || rod.source === 'shop' || rod.source === 'donate')) {
        btn.addEventListener('click', () => {
          if (isOwned) {
            if (this.cb.onBuyOrEquipRod) this.cb.onBuyOrEquipRod(rod.id);
          } else if (rod.source === 'donate') {
            this.openDonateModal(state);
          } else {
            this.openWorkbenchCategory('rod');
          }
        });
      }
      listEl.appendChild(card);
    });
  }

  syncWorkbenchAutoLocks(state) {
    if (!state || !Array.isArray(state.inventory)) return;
    const invUids = new Set(state.inventory.map((f) => f.uid));
    for (const uid of Array.from(this.lockedFishUids)) {
      if (!invUids.has(uid)) this.lockedFishUids.delete(uid);
    }
    for (const uid of Array.from(this.manuallyUnlockedFishUids)) {
      if (!invUids.has(uid)) this.manuallyUnlockedFishUids.delete(uid);
    }
    for (const uid of Array.from(this.workbenchAutoLockedUids)) {
      if (!invUids.has(uid)) this.workbenchAutoLockedUids.delete(uid);
    }

    const { neededNames } = getWorkbenchStatus(state);
    const reservedBySpecies = new Set();

    // First note species that are already locked by the player
    for (const f of state.inventory) {
      if (this.lockedFishUids.has(f.uid) && neededNames.has(f.name)) {
        reservedBySpecies.add(f.name);
      }
    }

    // Auto-lock 1 specimen of each species needed for an uncrafted Workbench recipe,
    // unless the player explicitly unlocked that specimen!
    for (const f of state.inventory) {
      if (!neededNames.has(f.name)) {
        if (this.workbenchAutoLockedUids.has(f.uid)) {
          this.workbenchAutoLockedUids.delete(f.uid);
          this.lockedFishUids.delete(f.uid);
        }
        continue;
      }
      if (this.manuallyUnlockedFishUids.has(f.uid)) continue;
      if (!reservedBySpecies.has(f.name)) {
        reservedBySpecies.add(f.name);
        this.lockedFishUids.add(f.uid);
        this.workbenchAutoLockedUids.add(f.uid);
      }
    }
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
      const isDonateLocked = !unlocked && b.source === 'donate';
      const btn = document.createElement('button');
      btn.className = `bait-row-btn ${state.selectedBaitId === b.id ? 'selected' : ''}`;
      btn.disabled = !unlocked && !isDonateLocked;
      btn.innerHTML = `
        <img src="${baitIcon}" alt="" />
        <div>
          <div><strong>${gText.name}</strong></div>
          <div style="font-size:9px;color:#593826">
            ${unlocked ? tRodBonuses(b.bonuses).join(' • ') : isDonateLocked ? t('donat_open_pack_btn') : t('gear_craft_btn')}
          </div>
        </div>
      `;
      if (unlocked) {
        btn.addEventListener('click', () => {
          this.cb.onSelectBait(b.id);
          this.baitPopover.classList.add('hidden');
        });
      } else if (isDonateLocked) {
        btn.addEventListener('click', () => {
          this.baitPopover.classList.add('hidden');
          this.openDonateModal(state);
        });
      }
      this.baitPopoverList.appendChild(btn);
    });

    // 1. Active Loadout Showcase (removed from Gear tab for minimalist UI; keep safe guard)
    const showcase = document.getElementById('equipment-showcase');
    if (showcase) {
      showcase.innerHTML = '';
    }

    // 1b. Unique Collectible Rods Tab (20 Rods: Craft / Bestiary / Fished-Up Drops / NPC)
    this.renderRodsTab(state);

    // 1c. Dedicated Visual Workbench Tab (Exact Fish Species + Trophy Recipes)
    this.renderWorkbenchTab(state);

    // 2. Craftable Tackle Grid (Reels / Lines / Baits)
    this.renderGearCraftTab(state);

    // 3. Fish & Junk Market Tab (Minimalist Ice Tray & Scale + Auto-Lock Workbench Fish)
    this._lastShopState = state;
    this.syncWorkbenchAutoLocks(state);
    document.getElementById('shop-fish-count').textContent = `${state.inventory.length}`;
    const sellableGold = state.inventory.reduce(
      (sum, f) => (this.lockedFishUids.has(f.uid) ? sum : sum + (Number(f.goldValue) || 0)),
      0,
    );
    const totalGold = state.inventory.reduce((sum, f) => sum + f.goldValue, 0);
    const totalWeight = state.inventory.reduce((sum, f) => sum + (Number(f.weightKg) || 0), 0);
    const elBasketGold = document.getElementById('basket-total-gold');
    if (elBasketGold) elBasketGold.textContent = `${totalGold.toLocaleString()} ${t('unit_gold')}`;
    const elTotalWeight = document.getElementById('basket-total-weight');
    if (elTotalWeight) elTotalWeight.textContent = `${totalWeight.toFixed(1)} ${t('unit_kg')}`;
    const btnSellAll = document.getElementById('btn-sell-all');
    const hasSellable = state.inventory.some((f) => !this.lockedFishUids.has(f.uid));
    if (btnSellAll) {
      btnSellAll.disabled = !hasSellable;
      btnSellAll.textContent = hasSellable
        ? `${t('btn_sell_all')} (+${sellableGold.toLocaleString()} ${t('unit_gold')})`
        : t('btn_sell_all');
    }
    const btnSellAllAd = document.getElementById('btn-sell-all-ad');
    if (btnSellAllAd) {
      btnSellAllAd.disabled = !hasSellable;
      btnSellAllAd.textContent = t('ad_sell_all_2x', { g: (sellableGold * 2).toLocaleString() });
    }

    const invList = document.getElementById('inventory-fish-list');
    const prevScrollTop = invList ? invList.scrollTop : 0;
    const prevCount = this._lastMarketInvCount ?? -1;
    this._lastMarketInvCount = state.inventory.length;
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

      const padlockSvg = `<svg class="ice-lock-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;

      sortedInv.forEach((item) => {
        const catalogEntry =
        pool.find((p) => p.id === item.itemId && (!item.name || p.name === item.name)) ||
        (item.name ? pool.find((p) => p.name === item.name) : null) ||
        pool.find((p) => p.id === item.itemId) ||
        pool[0];
        const sprUrl = item.sprite?.dataUrl || catalogEntry?.sprite?.dataUrl || '';
        const rIdx = item.rarityIndex ?? catalogEntry?.rarityIndex ?? 0;
        const rColor = item.rarityColor || catalogEntry?.rarityColor || RARITY_TIERS[rIdx]?.color || '#6ba6be';
        const rName = item.rarityName || catalogEntry?.rarityName || RARITY_TIERS[rIdx]?.name || 'COMMON';
        const isSelected = selectedItem && item.uid === selectedItem.uid;
        const isLocked = this.lockedFishUids.has(item.uid);
        const isWbAutoLock = isLocked && this.workbenchAutoLockedUids.has(item.uid);
        const lockTitle = isWbAutoLock
          ? (t('tab_sell') === 'Рынок' ? 'Отложено для верстака' : 'Reserved for Workbench')
          : (t('tab_sell') === 'Рынок' ? 'Защищено от продажи' : 'Protected from sale');

        const isRareGlow = rIdx >= 3;
        const isLegendGlow = rIdx >= 5;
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
        card.className = `ice-catch-card ${isLegendGlow ? 'card-cosmic is-legend-glow' : ''} ${isRareGlow ? 'is-rare-glow' : ''} ${isSelected ? 'is-selected' : ''} ${isLocked ? 'is-locked' : ''} ${isWbAutoLock ? 'is-wb-locked' : ''}`.trim();
        card.dataset.rarity = item.rarityId || RARITY_TIERS[rIdx]?.id || 'common';
        card.style.setProperty('--card-accent', rColor);
        const locName = tItemName(item.name || 'Unknown Catch');
        card.innerHTML = `
          <div class="ice-card-top">
            <span class="ice-tier-pill">${tRarity(item.rarityId, rName).toUpperCase()}</span>
            ${isLocked ? `<span class="ice-lock-pin is-locked ${isWbAutoLock ? 'is-wb-lock' : ''}" title="${lockTitle}">${padlockSvg}</span>` : ''}
          </div>
          <div class="ice-card-icon-wrap">
            ${sparkleHtml}
            <img class="ice-card-sprite" src="${sprUrl}" alt="" />
          </div>
          <div class="ice-card-name" title="${locName}">${locName}</div>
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
      // Keep scroll steady if fish count changed while Market is open; reset cleanly on first open
      invList.scrollTop = prevCount === -1 ? 0 : Math.min(prevScrollTop, invList.scrollHeight);
    }

    this.renderHarborScale(selectedItem, pool);

    // 4. Bestiary Achievement Book Tab
    const caughtCount = Object.keys(state.caughtSpecies || {}).length;
    this.renderBestiaryCodex(state, pool);

    // 6. Per-Biome Shore Auto-Rod Builder & Compact 2-Column 5-Star Workshop
    const activeBiomeObj = BIOMES.find((b) => b.id === state.currentBiomeId) || BIOMES[0];
    const activeBiomeId = activeBiomeObj.id;
    const slotState = normalizeWinchSlotState(state.biomeWinches && state.biomeWinches[activeBiomeId]);
    const costs = getBiomeWinchCosts(activeBiomeId);
    document.getElementById('winch-modal-title').textContent = `${t('winch_title')} · ${tBiome(activeBiomeObj).name}`;
    const winchBody = document.getElementById('winch-modal-body');

    // Uniform 16px stroke-1.75 SVG line icons (zero emojis)
    const autorodIcons = {
      speed: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
      quality: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 12c.94-3.46 4.94-6 8.5-6 3.56 0 6.06 2.54 7 6-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6Z"/><path d="M18 12v.5"/><path d="M2 8.5 6.5 12 2 15.5"/></svg>`,
      offlineSpeed: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`,
      offlineTime: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>`,
      crateCap: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>`,
      multiCatch: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 2 9 4.9-9 4.9-9-4.9Z"/><path d="m3 12 9 4.9 9-4.9"/><path d="m3 17 9 4.9 9-4.9"/></svg>`,
    };

    if (!slotState.built) {
      const hasToken = (state.winchTokens || 0) > 0;
      const canBuild = hasToken || state.gold >= costs.buildCost;
      const winchIcon = this.catalog?.biomes?.auto_rod_winch?.dataUrl || s2.autoFisher.winchRigs[0].dataUrl;
      winchBody.innerHTML = `
        <div class="autorod-build-card">
          <div class="autorod-rig-plate">
            <img src="${winchIcon}" alt="" />
          </div>
          <div class="autorod-build-copy">
            <h3>${t('winch_construct_title')}</h3>
            <p>${t('winch_construct_desc')}</p>
          </div>
          <button id="btn-build-winch-now" class="wood-action-btn ${canBuild ? 'accent' : ''}" ${!canBuild ? 'disabled' : ''}>
            ${hasToken ? t('winch_build_kit') : t('winch_build_gold', { c: costs.buildCost.toLocaleString() })}
          </button>
        </div>
      `;
      if (canBuild) {
        document.getElementById('btn-build-winch-now').addEventListener('click', () => {
          this.cb.onBuildWinchSlot(this.activeWinchSlotId);
        });
      }
    } else {
      const hasToken = (state.winchTokens || 0) > 0;
      const totalStars = getAutoRodTotalStars(slotState);
      const maxTotalStars = AUTO_ROD_UPGRADES.length * MAX_AUTO_ROD_STARS;
      const visualTierIdx = totalStars >= 20 ? 2 : totalStars >= 10 ? 1 : 0;
      const rigSprUrl = this.catalog?.biomes?.auto_rod_winch?.dataUrl || s2.autoFisher.winchRigs[visualTierIdx].dataUrl;
      const autoLvl = state.upgrades?.autoEfficiency || 1;
      const onlineSec = getAutoRodCycleSec(slotState, autoLvl);
      const offlineSlowdown = getAutoRodOfflineSlowdown(slotState);
      const offlineSec = getAutoRodOfflineCycleSec(slotState, autoLvl);
      const offlineHours = getAutoRodOfflineMaxHours(slotState);
      const doublePct = getAutoRodDoubleCatchChance(slotState);
      const qualityStars = slotState.upgrades.quality || 0;
      const crateInfo = this.cb.getCrateInfo ? this.cb.getCrateInfo() : { count: 0, max: 15 };
      const cratePct = Math.min(100, Math.round((crateInfo.count / Math.max(1, crateInfo.max)) * 100));
      const odds = this.cb.getAutoRodOdds ? this.cb.getAutoRodOdds(qualityStars) : null;
      const activeBreakdown = (odds?.breakdown || []).filter((b) => !b.locked && b.pct >= 0.05);

      const spectrumBarHtml = activeBreakdown
        .map((b) => `<span class="autorod-bar-seg" style="width:${b.pct.toFixed(2)}%;background:${b.tier.color}" title="${tRarity(b.tier.id)} ${b.pct.toFixed(1)}%"></span>`)
        .join('');

      const legendHtml = activeBreakdown
        .map((b) => {
          const pctStr = b.pct >= 10 ? Math.round(b.pct) : b.pct.toFixed(1);
          return `<span class="autorod-legend-item"><span class="autorod-odd-dot" style="background:${b.tier.color}"></span><span class="autorod-legend-name">${tRarity(b.tier.id)}</span><span class="autorod-legend-pct tabular">${pctStr}%</span></span>`;
        })
        .join('');

      const maxSizeNote = qualityStars >= 5 ? t('winch_spec_maxsize_royal') : t('winch_spec_maxsize_giant');
      const slowStr = offlineSlowdown.toFixed(offlineSlowdown % 1 === 0 ? 0 : 1);

      winchBody.innerHTML = `
        <div class="autorod-dashboard">
          <div class="autorod-top-strip">
            <div class="autorod-rig-summary">
              <div class="autorod-rig-plate">
                <img src="${rigSprUrl}" alt="" />
              </div>
              <div class="autorod-rig-meta">
                <div class="autorod-rating-row">
                  <span class="autorod-rating-val tabular">${t('winch_stars_total', { s: totalStars, max: maxTotalStars })}</span>
                  <button id="btn-winch-collect" class="autorod-collect-btn">${t('autocatch_open_btn', { c: crateInfo.count })}</button>
                </div>
                <div class="autorod-crate-row">
                  <span class="autorod-crate-label">${t('winch_spec_crate')}</span>
                  <div class="autorod-crate-track"><span class="autorod-crate-fill" style="width:${cratePct}%"></span></div>
                  <span class="autorod-crate-num tabular">${crateInfo.count}/${crateInfo.max}</span>
                </div>
              </div>
            </div>

            <div class="autorod-telemetry-grid">
              <div class="autorod-stat-cell">
                <div class="autorod-stat-label"><span class="autorod-ico">${autorodIcons.speed}</span>${t('winch_spec_online')}</div>
                <div class="autorod-stat-value tabular">${t('winch_spec_online_val', { s: onlineSec })}</div>
              </div>
              <div class="autorod-stat-cell">
                <div class="autorod-stat-label"><span class="autorod-ico">${autorodIcons.offlineSpeed}</span>${t('winch_spec_offline')}</div>
                <div class="autorod-stat-value tabular">${t('winch_spec_offline_val', { s: offlineSec })}</div>
                <div class="autorod-stat-sub tabular">${t('winch_spec_offline_sub', { m: slowStr })}</div>
              </div>
              <div class="autorod-stat-cell">
                <div class="autorod-stat-label"><span class="autorod-ico">${autorodIcons.offlineTime}</span>${t('winch_spec_offline_time')}</div>
                <div class="autorod-stat-value tabular">${t('winch_spec_offline_time_val', { h: offlineHours })}</div>
              </div>
              <div class="autorod-stat-cell">
                <div class="autorod-stat-label"><span class="autorod-ico">${autorodIcons.multiCatch}</span>${t('winch_spec_double')}</div>
                <div class="autorod-stat-value tabular">${doublePct}%</div>
              </div>
            </div>
          </div>

          <div class="autorod-spectrum-card">
            <div class="autorod-spectrum-head">
              <span class="autorod-section-label">${t('winch_spec_catches_head')}</span>
              <span class="autorod-catches-note">${maxSizeNote}</span>
            </div>
            <div class="autorod-spectrum-bar">${spectrumBarHtml}</div>
            <div class="autorod-legend-row">${legendHtml}</div>
          </div>

          <div class="autorod-upgrades-section">
            <div class="autorod-section-label">${t('winch_upgrades_head')}</div>
            <div class="autorod-upgrades-grid" id="winch-star-upgrades"></div>
          </div>
        </div>
      `;

      const collectBtn = document.getElementById('btn-winch-collect');
      if (collectBtn && this.cb.onCollectCrate) {
        collectBtn.addEventListener('click', () => this.cb.onCollectCrate());
      }

      const formatVal = (trackId, stars) => {
        const def = AUTO_ROD_UPGRADES.find((u) => u.id === trackId);
        const v = def.values[stars];
        if (trackId === 'speed') return `${v}${t('winch_unit_sec')}`;
        if (trackId === 'quality') return `${stars}★`;
        if (trackId === 'offlineSpeed') return `÷${v}`;
        if (trackId === 'offlineTime') return `${v}${t('winch_unit_hr')}`;
        if (trackId === 'crateCap') return `+${v}`;
        if (trackId === 'multiCatch') return `${v}%`;
        return String(v);
      };

      const gridWrap = document.getElementById('winch-star-upgrades');
      AUTO_ROD_UPGRADES.forEach((upg) => {
        const stars = slotState.upgrades[upg.id] || 0;
        const isMax = stars >= MAX_AUTO_ROD_STARS;
        const upgCost = getAutoRodUpgradeCost(activeBiomeId, upg.id, stars);
        const canUpg = !isMax && (hasToken || state.gold >= upgCost);

        let starsHtml = '';
        for (let i = 0; i < MAX_AUTO_ROD_STARS; i++) {
          starsHtml += `<span class="autorod-star ${i < stars ? 'filled' : ''}">★</span>`;
        }

        const valProgression = isMax
          ? `<span class="autorod-val-next tabular">${formatVal(upg.id, stars)}</span>`
          : `<span class="autorod-val-cur tabular">${formatVal(upg.id, stars)}</span><span class="autorod-val-arrow">→</span><span class="autorod-val-next tabular">${formatVal(upg.id, stars + 1)}</span>`;

        const card = document.createElement('div');
        card.className = `autorod-upg-card ${isMax ? 'is-max' : ''}`;
        card.innerHTML = `
          <div class="autorod-upg-top">
            <div class="autorod-upg-title-wrap">
              <span class="autorod-ico">${autorodIcons[upg.id] || autorodIcons.speed}</span>
              <span class="autorod-upg-name">${t(`winch_upg_${upg.id}_name`)}</span>
            </div>
            <div class="autorod-stars" aria-label="${stars} / ${MAX_AUTO_ROD_STARS}">${starsHtml}</div>
          </div>
          <div class="autorod-upg-desc">${t(`winch_upg_${upg.id}_desc`)}</div>
          <div class="autorod-upg-footer">
            <div class="autorod-upg-val">${valProgression}</div>
            ${
              isMax
                ? `<span class="autorod-max-tag">${t('winch_max')}</span>`
                : `<button class="autorod-upg-btn ${canUpg ? 'can-buy' : ''}" ${!canUpg ? 'disabled' : ''}>
                    ${hasToken ? t('winch_upg_kit') : t('winch_upg_gold', { c: upgCost.toLocaleString() })}
                  </button>`
            }
          </div>
        `;
        if (canUpg) {
          card.querySelector('.autorod-upg-btn').addEventListener('click', () => {
            this.cb.onUpgradeWinchTrack(this.activeWinchSlotId, upg.id);
          });
        }
        gridWrap.appendChild(card);
      });
    }

    // 7. Village Quest Board Modal!
    const qStack = document.getElementById('quest-cards-stack');
    qStack.innerHTML = '';
    (state.activeQuests || []).forEach((q) => {
      const qt = tQuest(q);
      const done = q.progress >= q.target;
      const isRu = t('tab_sell') === 'Рынок';
      const rewardParts = [`+${q.rewardGold} ${t('unit_gold')}`];
      if (q.rewardScrap > 0) rewardParts.push(`+${q.rewardScrap} ${isRu ? 'лома' : 'Scrap'}`);
      if (q.rewardKeys > 0) rewardParts.push(`+${q.rewardKeys} ${isRu ? 'кл.' : 'Key'}`);

      const div = document.createElement('div');
      div.className = 'quest-card';
      div.innerHTML = `
        <div>
          <div style="font-size:12px;font-weight:700;margin-bottom:3px">${qt.title}</div>
          <div style="font-size:10px;color:#593826;margin-bottom:4px">${qt.desc}</div>
          <div style="font-size:10px;color:#1f6e46;font-weight:700">
            ${Math.min(q.progress, q.target)}/${q.target} • ${rewardParts.join(' • ')}
          </div>
        </div>
        <button class="wood-action-btn ${done ? 'accent' : ''}" ${!done ? 'disabled' : ''}>
          ${done ? t('npc_turnin') : t('npc_in_progress')}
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
    const totalGoldEarned = Math.max(Number(state.totalGoldEarned) || 0, Number(state.gold) || 0);
    BIOMES.forEach((b) => {
      const tb = tBiome(b);
      const unlocked = this.cb.isBiomeUnlocked(b);
      const isCurrent = state.currentBiomeId === b.id;
      const card = document.createElement('div');
      card.className = `biome-card ${isCurrent ? 'current' : ''} ${!unlocked ? 'is-locked' : ''}`.trim();
      const reqLine = unlocked
        ? t('portal_attuned', { c: caughtCount, t: pool.length })
        : t('portal_req_prog', {
            c: Math.min(caughtCount, b.unlockSpecies),
            req: b.unlockSpecies,
            g: Math.min(totalGoldEarned, b.unlockGold || 0).toLocaleString(),
            greq: (b.unlockGold || 0).toLocaleString(),
          });
      card.innerHTML = `
        <div class="biome-card-top">
          <div class="biome-card-head">
            <h3>${tb.name}</h3>
            <span class="biome-swatch" style="background:${b.swatch}"></span>
          </div>
          <p>${tb.description}</p>
        </div>
        <div class="biome-card-foot">
          <div class="biome-req">${reqLine}</div>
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

    const s3ui = this.catalog?.sheet3?.ui;

    const modalOpen = this.isAnyModalOpen() || Boolean(this.cinemaFX?.active);
    if (this.elTouchControls) {
      this.elTouchControls.classList.toggle('is-hidden-overlay', modalOpen);
    }
    this.updateMobileTouchLabels(player, nearestInteract, modalOpen);

    // 1. High-Contrast World Interaction Prompt positioned strictly ABOVE the target object (clamped inside viewport!)
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const padX = vw <= 640 ? 74 : 96;
    if (nearestInteract && !this.isAnyModalOpen() && (player.state === FISHING_STATES.IDLE || player.state === FISHING_STATES.WALKING)) {
      const targetX = nearestInteract.x !== undefined ? nearestInteract.x : player.x;
      const targetZ = nearestInteract.z !== undefined ? nearestInteract.z : player.z;
      const targetH = nearestInteract.promptHeight || 2.55;
      const { sx, sy } = this.projectToScreen(targetX, 0.30 + targetH, targetZ, camera);
      this.elPrompt.style.left = `${Math.round(Math.max(padX, Math.min(vw - padX, sx)))}px`;
      this.elPrompt.style.top = `${Math.round(Math.max(58, Math.min(vh - 96, sy - 10)))}px`;
      this.elPromptLabel.textContent = nearestInteract.label;
      this.elPrompt.classList.remove('hidden');
    } else {
      this.elPrompt.classList.add('hidden');
    }

    // 2. Cast Power Gauge (Uses exact computeCastTarget so Abyss is strictly boat-only!)
    if (player.state === FISHING_STATES.CASTING && player.castCharging) {
      const { sx, sy } = this.projectToScreen(player.x, player.y + 2.2, player.z, camera);
      this.elCastWrap.style.left = `${Math.round(Math.max(66, Math.min(vw - 66, sx)))}px`;
      this.elCastWrap.style.top = `${Math.round(Math.max(54, Math.min(vh - 96, sy)))}px`;
      this.elCastFill.style.width = `${Math.round(player.castPower * 100)}%`;

      const target = player.computeCastTarget(state.upgrades, this.cb.getTrophyBuffs());
      const zone = player.lake.getDepthZone(target.x, target.z);
      const zoneNames = [t('zone_0'), t('zone_1'), t('zone_2'), t('zone_3')];
      const zoneCols = ['#52d681', '#4bb3fd', '#ffb627', '#c76dff'];
      this.elCastZone.textContent = zoneNames[zone];
      this.elCastFill.style.background = zoneCols[zone];
      this.elCastWrap.classList.remove('hidden');
    } else {
      this.elCastWrap.classList.add('hidden');
    }

    // 2b. Floating Compact Balatro Multiplier Text Above Player's Head (clean numbers only, lifted higher)
    const comboRoot = document.getElementById('hud-combo-widget');
    if (comboRoot && !comboRoot.classList.contains('hidden')) {
      const yLift = player.state === FISHING_STATES.CASTING && player.castCharging ? 3.35 : 2.85;
      const { sx, sy } = this.projectToScreen(player.x, player.y + yLift, player.z, camera);
      comboRoot.style.left = `${Math.round(Math.max(44, Math.min(vw - 44, sx)))}px`;
      comboRoot.style.top = `${Math.round(Math.max(48, Math.min(vh - 90, sy)))}px`;
    }

    // 3. Bite (! + HIT!) Popup
    if (player.state === FISHING_STATES.NIBBLING && player.nibbleStage === 'BITE_ACTIVE' && s3ui && this.elBite) {
      const { sx, sy } = this.projectToScreen(player.bobber.x, player.bobber.y + 0.55, player.bobber.z, camera);
      this.elBite.style.left = `${Math.round(Math.max(44, Math.min(vw - 44, sx)))}px`;
      this.elBite.style.top = `${Math.round(Math.max(56, Math.min(vh - 80, sy)))}px`;
      const isBoss = player.pendingCatch && player.pendingCatch.rarityIndex >= 5;
      const alertSpr = isBoss ? s3ui.alertRed : s3ui.alertYellow;
      if (this.elBiteAlert && alertSpr?.dataUrl) this.elBiteAlert.src = alertSpr.dataUrl;
      if (this.elBiteBadge && s3ui.badgeHit?.dataUrl) this.elBiteBadge.src = s3ui.badgeHit.dataUrl;
      this.elBite.classList.remove('hidden');
    } else if (this.elBite) {
      this.elBite.classList.add('hidden');
    }

    // 4. Horizontal Tension Bar + Two-Phase Boss Thrash Warning!
    const isFightingMinigame = Boolean(player.state === FISHING_STATES.FIGHTING && player.pendingCatch && this.elMinigame);
    document.body.classList.toggle('is-fishing-minigame', isFightingMinigame);
    if (isFightingMinigame) {
      this.elMinigame.classList.remove('hidden');
      const item = player.pendingCatch;
      const isBoss = item.rarityIndex >= 5;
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
        player.reel.fishPos >= player.reel.barPos - 0.02 &&
        player.reel.fishPos <= player.reel.barPos + player.reel.barWidth + 0.02;
      const thrashWarn = Boolean(player.reel.thrashWarn);
      const inSweetSpot = Boolean(player.reel.inSweetSpot);
      const comboMult = player.reel.comboMult || 1.0;

      this.elSafeZone?.classList.toggle('slipping', !inZone || thrashing);
      this.elSafeZone?.classList.toggle('is-sweet', inSweetSpot);
      this.elDangerIcon?.classList.toggle('active', thrashing || thrashWarn || !inZone || player.reel.progress < 0.25);
      this.elMinigame?.classList.toggle('is-thrash-warn', thrashWarn);

      const comboEl = document.getElementById('reel-combo-pill');
      if (comboEl) {
        const showCombo = comboMult > 1.05 && !thrashing;
        comboEl.classList.toggle('hidden', !showCombo);
        if (showCombo) comboEl.textContent = `×${comboMult.toFixed(1)}`;
      }

      const starEl = document.getElementById('reel-bonus-star');
      const starRingEl = document.getElementById('reel-bonus-ring');
      if (starEl) {
        const showStar = Boolean(player.reel.starActive);
        starEl.classList.toggle('hidden', !showStar);
        if (showStar) {
          starEl.style.left = `${player.reel.starPos * 100}%`;
          if (starRingEl) {
            starRingEl.style.width = `${Math.round((player.reel.starProgress || 0) * 100)}%`;
          }
        }
      }

      if (thrashing) {
        if (this.elTensionCue) this.elTensionCue.textContent = t('mg_release');
        if (this.elReelTopHint) this.elReelTopHint.textContent = t('mg_hint_release');
        if (this.elReelStatus) this.elReelStatus.textContent = t('mg_thrash');
      } else if (thrashWarn) {
        if (this.elTensionCue) this.elTensionCue.textContent = t('mg_surge_cue');
        if (this.elReelTopHint) this.elReelTopHint.textContent = t('mg_hint_release');
        if (this.elReelStatus) this.elReelStatus.textContent = t('mg_surge_warn');
      } else {
        const needHold = player.reel.fishPos > player.reel.barPos + player.reel.barWidth * 0.5;
        if (this.elTensionCue) {
          this.elTensionCue.textContent = inSweetSpot
            ? t('mg_sweet_cue')
            : inZone
              ? t('mg_pull')
              : (needHold ? t('mg_hold') : t('mg_ease'));
        }
        if (this.elReelTopHint) this.elReelTopHint.textContent = t('mg_hint');
        if (this.elReelStatus) {
          this.elReelStatus.textContent = inSweetSpot
            ? t('mg_sweet_status', { m: comboMult.toFixed(1) })
            : inZone
              ? t('mg_reeling')
              : t('mg_slipping');
        }
      }

      if (this.elProgressFill) {
        this.elProgressFill.style.height = `${Math.round(player.reel.progress * 100)}%`;
      }

      if (inZone && !thrashing && this.elReelCrank) {
        this.crankAngle = (this.crankAngle + dt * (inSweetSpot ? 780 : 520)) % 360;
        this.elReelCrank.style.transform = `rotate(${Math.round(this.crankAngle / 30) * 30}deg)`;
      }
    } else if (this.elMinigame) {
      this.elMinigame.classList.add('hidden');
    }
  }

  updateMobileTouchLabels(player, nearestInteract, modalOpen) {
    if (!this.elTouchActionBtn || !this.elTouchActionLabel || modalOpen) return;
    const st = player.state;
    const isBiting = st === FISHING_STATES.NIBBLING && player.nibbleStage === 'BITE_ACTIVE';
    const isFighting = st === FISHING_STATES.FIGHTING;
    const thrashing = Boolean(player.reel?.thrashing);

    this.elTouchActionBtn.classList.toggle('is-bite', isBiting);
    this.elTouchActionBtn.classList.toggle('is-fight', isFighting && !thrashing);
    this.elTouchActionBtn.classList.toggle('is-warn', isFighting && thrashing);

    if (isFighting) {
      this.elTouchActionLabel.textContent = thrashing ? t('touch_release') : t('touch_reel');
    } else if (isBiting) {
      this.elTouchActionLabel.textContent = t('touch_hook');
    } else if (st === FISHING_STATES.NIBBLING || st === FISHING_STATES.CASTING) {
      this.elTouchActionLabel.textContent = st === FISHING_STATES.CASTING ? t('touch_cast') : t('touch_wait');
    } else {
      this.elTouchActionLabel.textContent = t('touch_cast');
    }

    if (this.elTouchInteractBtn) {
      const showInteract = Boolean(nearestInteract) && (st === FISHING_STATES.IDLE || st === FISHING_STATES.WALKING);
      this.elTouchInteractBtn.classList.toggle('hidden', !showInteract);
      if (showInteract && nearestInteract?.label) {
        this.elTouchInteractBtn.title = nearestInteract.label;
      }
    }
  }
}
