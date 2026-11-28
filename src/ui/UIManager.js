import * as THREE from 'three';
import {
  BIOMES,
  RARITY_TIERS,
  BAIT_TYPES,
  UPGRADE_TRACKS,
  TROPHY_PLAQUES,
  getUpgradeCost,
} from '../data/gameData.js';
import { FISHING_STATES } from '../entities/PlayerController.js';

export class UIManager {
  constructor(catalog, callbacks) {
    this.catalog = catalog;
    this.cb = callbacks;

    this.catchBannerTimer = 0;
    this.levelUpTimer = 0;
    this.crankAngle = 0;
    this.projVec = new THREE.Vector3();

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
    this.elGold = document.getElementById('hud-gold-amount');
    this.elCoinIcon = document.getElementById('hud-coin-icon');
    this.elBiomeName = document.getElementById('hud-biome-name');
    this.elBiomeDot = document.getElementById('hud-biome-dot');

    this.elRodIcon = document.getElementById('hud-rod-icon');
    this.elRodLvl = document.getElementById('hud-rod-lvl');
    this.elBaitIcon = document.getElementById('hud-bait-icon');
    this.elBaitName = document.getElementById('hud-bait-name');
    this.elCrateIcon = document.getElementById('hud-crate-icon');
    this.elCrateCount = document.getElementById('hud-crate-count');
    this.btnSound = document.getElementById('btn-sound-toggle');

    this.loaderDrawer = document.getElementById('sprite-loader-drawer');
    this.loaderStatus = document.getElementById('sprite-loader-status');
    this.dropzone = document.getElementById('sprite-dropzone');
    this.fileInput = document.getElementById('sprite-file-input');

    this.baitPopover = document.getElementById('bait-selector-popover');
    this.baitPopoverList = document.getElementById('bait-popover-list');

    this.elPrompt = document.getElementById('interact-prompt');
    this.elPromptHand = document.getElementById('interact-hand-img');
    this.elPromptSpacebar = document.getElementById('interact-spacebar-img');
    this.elPromptLabel = document.getElementById('interact-label');

    this.elCastWrap = document.getElementById('cast-bar-wrap');
    this.elCastFill = document.getElementById('cast-bar-fill');
    this.elCastZone = document.getElementById('cast-zone-label');

    this.elBite = document.getElementById('bite-indicator');
    this.elBiteAlert = document.getElementById('bite-alert-img');
    this.elBiteBadge = document.getElementById('bite-badge-img');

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
    this.modalTrophy = document.getElementById('modal-trophy');
    this.modalPortal = document.getElementById('modal-portal');
    this.modalGuide = document.getElementById('modal-guide');
    this.elToastStack = document.getElementById('toast-stack');
  }

  syncStaticSheetIcons() {
    if (!this.catalog?.loaded) return;
    const s2 = this.catalog.sheet2;
    const s3 = this.catalog.sheet3;

    // Tension Bar Sliced Assets (Sheet 3 Band 2)
    if (s3.ui.tensionFrame) this.elTensionFrameBg.src = s3.ui.tensionFrame.dataUrl;
    if (s3.ui.tensionFishCursor) this.elFishMarkerIcon.src = s3.ui.tensionFishCursor.dataUrl;
    if (s3.ui.tensionDangerTri) this.elDangerIcon.src = s3.ui.tensionDangerTri.dataUrl;
    if (s3.ui.tensionVertGauge) this.elVertFrame.src = s3.ui.tensionVertGauge.dataUrl;
    if (s3.ui.tensionReelIcon) this.elReelCrank.src = s3.ui.tensionReelIcon.dataUrl;

    // Interaction Prompt Sliced Assets (Sheet 3 Band 4)
    if (s3.vfx.handCursor) this.elPromptHand.src = s3.vfx.handCursor.dataUrl;
    if (s3.vfx.spacebarBadge) this.elPromptSpacebar.src = s3.vfx.spacebarBadge.dataUrl;

    // Coins & Modal Header Icons (Sheets 2 & 3)
    const coinUrl = s3.ui.coin1?.dataUrl || '';
    this.elCoinIcon.src = coinUrl;
    document.getElementById('catch-coin-icon').src = coinUrl;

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

    [this.modalShop, this.modalTrophy, this.modalPortal, this.modalGuide].forEach((m) => {
      m.addEventListener('mousedown', (e) => {
        if (e.target === m) m.classList.add('hidden');
      });
    });

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.activateShopTab(btn.getAttribute('data-tab')));
    });

    document.getElementById('btn-sell-all').addEventListener('click', () => this.cb.onSellAll());
    document.getElementById('btn-top-bait').addEventListener('click', () => this.toggleBaitPopover());
    document.getElementById('card-top-rod')?.addEventListener('click', () => {
      this.showToast('Walk to the Angler\'s Cabin [E] to upgrade your gear');
    });
    document.getElementById('card-top-crate')?.addEventListener('click', () => {
      this.showToast('Walk to the Dock Crate [E] by the pier to collect your haul');
    });

    this.btnSound.addEventListener('click', () => {
      const on = this.cb.onToggleSound();
      this.btnSound.textContent = `SFX: ${on ? 'ON' : 'OFF'}`;
    });

    document.getElementById('btn-help-toggle').addEventListener('click', () => {
      this.closeAllModals();
      this.modalGuide.classList.remove('hidden');
    });

    // Collapsible [Load Sprites 1-2-3] Button & Drag-and-Drop Support
    document.getElementById('btn-sprite-loader-toggle').addEventListener('click', () => {
      this.loaderDrawer.classList.toggle('hidden');
    });
    document.getElementById('btn-close-loader').addEventListener('click', () => {
      this.loaderDrawer.classList.add('hidden');
    });

    this.fileInput.addEventListener('change', (e) => {
      if (e.target.files?.length) {
        this.cb.onLoadCustomSheets(e.target.files);
      }
    });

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
      if (e.dataTransfer?.files?.length) {
        this.cb.onLoadCustomSheets(e.dataTransfer.files);
      }
    });
  }

  setLoaderStatus(text, openDrawer = false) {
    this.loaderStatus.textContent = text;
    if (openDrawer) this.loaderDrawer.classList.remove('hidden');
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

  triggerHotbarSlot(slot) {
    document.querySelectorAll('.hotbar-slot').forEach((b) => {
      b.classList.toggle('active', Number(b.getAttribute('data-slot')) === slot);
    });
    this.baitPopover.classList.add('hidden');

    switch (slot) {
      case 1: this.closeAllModals(); break;
      case 2: this.openShop('upgrades'); break;
      case 3: this.openShop('sell'); break;
      case 4: this.toggleBaitPopover(); break;
      case 5: this.openShop('upgrades'); break;
      case 6: this.cb.onCollectCrate(); break;
      case 7: this.openTrophyModal(); break;
      case 8: this.openPortalModal(); break;
    }
  }

  isAnyModalOpen() {
    return (
      !this.modalShop.classList.contains('hidden') ||
      !this.modalTrophy.classList.contains('hidden') ||
      !this.modalPortal.classList.contains('hidden') ||
      !this.modalGuide.classList.contains('hidden')
    );
  }

  closeAllModals() {
    this.modalShop.classList.add('hidden');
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

  openShop(tab = 'upgrades') {
    this.closeAllModals();
    this.activateShopTab(tab);
    this.cb.onRefreshModals();
    this.modalShop.classList.remove('hidden');
  }

  openTrophyModal() {
    this.closeAllModals();
    this.cb.onRefreshModals();
    this.modalTrophy.classList.remove('hidden');
  }

  openPortalModal() {
    this.closeAllModals();
    this.cb.onRefreshModals();
    this.modalPortal.classList.remove('hidden');
  }

  showToast(text) {
    const div = document.createElement('div');
    div.className = 'pixel-toast';
    div.textContent = text;
    this.elToastStack.appendChild(div);
    setTimeout(() => div.remove(), 2900);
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

  showCatchBanner(item) {
    this.elCatchImg.src = item.sprite.dataUrl;
    this.elCatchSize.textContent = item.sizeShort;
    const starStr = item.stars > 0 ? ' ' + '*'.repeat(Math.min(5, item.stars)) : '';
    this.elCatchStars.textContent = `${item.rarityName.toUpperCase()}${starStr}`;
    this.elCatchStars.style.color = item.rarityColor;
    this.elCatchName.textContent = item.name;
    this.elCatchWeight.textContent = `${item.weightKg} kg`;
    this.elCatchGold.textContent = `+${item.goldValue}g`;

    this.elCatchCard.classList.toggle('high-rarity', item.rarityIndex >= 5);
    this.elCatchBanner.classList.remove('hidden');
    this.catchBannerTimer = 3.1;
  }

  getEquipmentSpriteForTrack(trackId, state) {
    const upg = this.catalog?.sheet3?.upgrades;
    const s2 = this.catalog?.sheet2;
    if (!upg || !s2) return '';

    const lvl = state.upgrades[trackId] || 1;
    if (trackId === 'reelStrength') {
      const idx = Math.min(upg.rods.length - 1, Math.floor((lvl - 1) / 3));
      return upg.rods[idx]?.dataUrl || '';
    }
    if (trackId === 'castRange') {
      const idx = Math.min(upg.hooks.length - 1, Math.floor((lvl - 1) / 3));
      return upg.hooks[idx]?.dataUrl || '';
    }
    if (trackId === 'baitPotency') {
      const baitObj = BAIT_TYPES.find((b) => b.id === state.selectedBaitId) || BAIT_TYPES[0];
      return upg.baits[Math.min(upg.baits.length - 1, baitObj.index)]?.dataUrl || '';
    }
    if (trackId === 'autoEfficiency') {
      const idx = lvl >= 7 ? 2 : lvl >= 4 ? 1 : 0;
      return s2.autoFisher.winchRigs[Math.min(s2.autoFisher.winchRigs.length - 1, idx)]?.dataUrl || '';
    }
    return '';
  }

  refreshHUD(state, autoSystem) {
    if (!this.catalog?.loaded) return;
    const s2 = this.catalog.sheet2;
    const s3 = this.catalog.sheet3;

    this.elGold.textContent = state.gold.toLocaleString();
    // Switch HUD coin sprite between 1, 5, and 10 gold coins as wealth grows!
    const coinSpr = state.gold >= 500 ? s3.ui.coin10 : state.gold >= 150 ? s3.ui.coin5 : s3.ui.coin1;
    if (coinSpr) this.elCoinIcon.src = coinSpr.dataUrl;

    const biome = BIOMES.find((b) => b.id === state.currentBiomeId) || BIOMES[0];
    this.elBiomeName.textContent = biome.name;
    this.elBiomeDot.style.background = biome.swatch;

    // Sheet 3 Hearts Row (Full / Half / Empty)
    const totalLevels =
      state.upgrades.reelStrength +
      state.upgrades.castRange +
      state.upgrades.baitPotency +
      state.upgrades.autoEfficiency;
    const trophyCount = Object.keys(state.unlockedTrophies).length;
    const halfHeartsTotal = Math.min(16, 6 + Math.floor((totalLevels - 4) * 0.6) + trophyCount);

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

    // Active Rod, Bait & Crate Top-Right Cards
    const rodUrl = this.getEquipmentSpriteForTrack('reelStrength', state);
    if (rodUrl) {
      this.elRodIcon.src = rodUrl;
    }

    const baitObj = BAIT_TYPES.find((b) => b.id === state.selectedBaitId) || BAIT_TYPES[0];
    const baitSpr = s3.upgrades.baits[Math.min(s3.upgrades.baits.length - 1, baitObj.index)];
    if (baitSpr) {
      this.elBaitIcon.src = baitSpr.dataUrl;
    }
    const shortBaitLabels = {
      worm: 'Worm', grub: 'Grub', firefly: 'Glow',
      feather1: 'Fly', feather2: 'Plume', spoon: 'Spoon', lure: 'Crank',
    };
    this.elBaitName.textContent = shortBaitLabels[baitObj.id] || 'Bait';

    const crateLen = autoSystem.crateItems.length;
    const crateCap = autoSystem.getCrateCapacity(state.upgrades.autoEfficiency);
    this.elCrateIcon.src = crateLen > 0 ? s2.props.fishFilledCrate.dataUrl : s2.props.emptyCrate.dataUrl;
    this.elRodLvl.textContent = `Lv${state.upgrades.reelStrength}`;
    this.elCrateCount.textContent = `${crateLen}/${crateCap}`;
    this.elCrateCount.classList.toggle('ready', crateLen > 0);
  }

  renderShopAndModals(state) {
    if (!this.catalog?.loaded) return;
    const upgSprites = this.catalog.sheet3.upgrades;
    const pool = this.catalog.lootCatalog;

    // 0. Bait Selector Popover (7 Sliced Sheet 3 Baits & Lures!)
    this.baitPopoverList.innerHTML = '';
    BAIT_TYPES.forEach((b) => {
      const unlocked = state.upgrades.baitPotency >= b.unlockLvl;
      const spr = upgSprites.baits[Math.min(upgSprites.baits.length - 1, b.index)];
      const btn = document.createElement('button');
      btn.className = `bait-row-btn ${state.selectedBaitId === b.id ? 'selected' : ''}`;
      btn.disabled = !unlocked;
      btn.innerHTML = `
        <img src="${spr ? spr.dataUrl : ''}" alt="" />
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

    // 1. Equipped Tackle Bar (Rods, Reels, Hooks, Lines from Sheet 3 Band 3!)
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
          <div class="upgrade-icon-box">
            <img src="${iconUrl}" alt="" />
          </div>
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

    // 3. Haul & Scrap Market Tab
    document.getElementById('shop-fish-count').textContent = `${state.inventory.length}`;
    const totalGold = state.inventory.reduce((sum, f) => sum + f.goldValue, 0);
    document.getElementById('basket-total-gold').textContent = `${totalGold.toLocaleString()}g`;
    document.getElementById('btn-sell-all').disabled = state.inventory.length === 0;

    const invList = document.getElementById('inventory-fish-list');
    invList.innerHTML = '';
    if (state.inventory.length === 0) {
      invList.innerHTML = `<div class="empty-state-box">Your basket is empty. Cast off the pier or empty the Dock Autocatch Crate!</div>`;
    } else {
      state.inventory.slice().reverse().forEach((item) => {
        const catalogEntry = pool.find((p) => p.id === item.itemId) || pool[0];
        const sprUrl = item.sprite?.dataUrl || catalogEntry?.sprite?.dataUrl || '';
        const actionVerb = item.category === 'junk' ? 'Recycle' : 'Sell';
        const row = document.createElement('div');
        row.className = 'fish-inv-row';
        row.innerHTML = `
          <div class="fish-inv-left">
            <img src="${sprUrl}" alt="" />
            <div>
              <div class="fish-inv-title">[${item.sizeShort}] ${item.name}</div>
              <div class="fish-inv-sub">${item.rarityName} • ${item.weightKg} kg</div>
            </div>
          </div>
          <button class="wood-action-btn accent">${actionVerb} +${item.goldValue}g</button>
        `;
        row.querySelector('button').addEventListener('click', () => this.cb.onSellOne(item.uid));
        invList.appendChild(row);
      });
    }

    // 4. Bestiary & Relics Codex Tab (All Sliced Sheet 1 Items!)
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

    // 5. Trophy & Artifact Museum Board Modal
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

    // 6. Rift Portal Modal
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

  updateDynamicOverlays(dt, camera, player, nearestLandmark, state) {
    if (this.catchBannerTimer > 0) {
      this.catchBannerTimer -= dt;
      if (this.catchBannerTimer <= 0) this.elCatchBanner.classList.add('hidden');
    }
    if (this.levelUpTimer > 0) {
      this.levelUpTimer -= dt;
      if (this.levelUpTimer <= 0) this.elLevelUp.classList.add('hidden');
    }

    const s3ui = this.catalog?.sheet3?.ui;

    // 1. Sheet 3 Spacebar/E Interaction Prompt Badge + Hand Cursor
    if (nearestLandmark && !this.isAnyModalOpen() && (player.state === FISHING_STATES.IDLE || player.state === FISHING_STATES.WALKING)) {
      const { sx, sy } = this.projectToScreen(player.x, player.y + 2.15, player.z, camera);
      this.elPrompt.style.left = `${sx}px`;
      this.elPrompt.style.top = `${sy}px`;
      this.elPromptLabel.textContent = nearestLandmark.label;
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
      const estX = player.x + 2.4 + (maxDist - 2.4) * player.castPower;
      const zone = player.lake.getDepthZone(estX, player.z);
      const zoneNames = ['Shallows', 'Mid Waters', 'Deep Shelf', 'Abyssal Trench'];
      const zoneCols = ['#52d681', '#4bb3fd', '#ffb627', '#c76dff'];
      this.elCastZone.textContent = zoneNames[zone];
      this.elCastFill.style.background = zoneCols[zone];
      this.elCastWrap.classList.remove('hidden');
    } else {
      this.elCastWrap.classList.add('hidden');
    }

    // 3. Sheet 3 Exclamation (! + HIT!) Bite Popup over Bobber
    if (player.state === FISHING_STATES.NIBBLING && player.nibbleStage === 'BITE_ACTIVE' && s3ui) {
      const { sx, sy } = this.projectToScreen(player.bobber.x, player.bobber.y + 0.55, player.bobber.z, camera);
      this.elBite.style.left = `${sx}px`;
      this.elBite.style.top = `${sy}px`;
      const isBoss = player.pendingCatch && player.pendingCatch.rarityIndex >= 6;
      this.elBiteAlert.src = (isBoss ? s3ui.alertRed : s3ui.alertYellow).dataUrl;
      this.elBiteBadge.src = s3ui.badgeHit.dataUrl;
      this.elBite.classList.remove('hidden');
    } else {
      this.elBite.classList.add('hidden');
    }

    // 4. Sheet 3 Horizontal Tension Bar Minigame Overlay
    if (player.state === FISHING_STATES.FIGHTING && player.pendingCatch && s3ui) {
      this.elMinigame.classList.remove('hidden');
      const item = player.pendingCatch;
      const isBoss = item.rarityIndex >= 6;
      this.elReelPanel.classList.toggle('boss-fight', isBoss);
      this.elReelRarity.textContent = `${item.rarityName.toUpperCase()} (${item.sizeShort})`;
      this.elReelRarity.style.color = item.rarityColor;

      // Position Green Safe Zone & Swimming Fish Cursor horizontally (0..100%)
      this.elSafeZone.style.left = `${player.reel.barPos * 100}%`;
      this.elSafeZone.style.width = `${player.reel.barWidth * 100}%`;
      this.elFishMarker.style.left = `${player.reel.fishPos * 100}%`;

      const inZone =
        player.reel.fishPos >= player.reel.barPos - 0.03 &&
        player.reel.fishPos <= player.reel.barPos + player.reel.barWidth + 0.03;

      this.elSafeZone.classList.toggle('slipping', !inZone);
      this.elDangerIcon.classList.toggle('active', !inZone || player.reel.progress < 0.25);

      // Show Sheet 3 PULL! badge when inside safe zone, or HOLD! badge when fish is to the right!
      const needHold = player.reel.fishPos > player.reel.barPos + player.reel.barWidth * 0.5;
      this.elTensionCue.src = (inZone ? s3ui.badgePull : (needHold ? s3ui.badgeHold : s3ui.alertBlue)).dataUrl;

      this.elProgressFill.style.height = `${Math.round(player.reel.progress * 100)}%`;
      this.elProgressFill.style.background = inZone ? '#58d87e' : '#e36444';
      this.elReelStatus.textContent = inZone ? 'Reeling in steadily!' : 'Keep fish cursor inside green zone!';

      if (inZone) {
        this.crankAngle = (this.crankAngle + dt * 520) % 360;
        this.elReelCrank.style.transform = `rotate(${Math.round(this.crankAngle / 30) * 30}deg)`;
      }
    } else {
      this.elMinigame.classList.add('hidden');
    }
  }
}
