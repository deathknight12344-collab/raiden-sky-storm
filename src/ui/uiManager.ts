import { BOUNTY_DEFS } from '../config/bounties';
import { DIFFICULTY } from '../config/constants';
import { ACE_CONTRACTS, UPGRADE_COSTS, UPGRADE_DEFS } from '../config/hangar';
import { SHIPS, SHIP_ORDER } from '../config/ships';
import { STAGES } from '../config/stages';
import {
  CHIP_ELEMENT_META,
  TACTICAL_CHIPS,
  TACTICAL_CHIP_ORDER,
} from '../config/tacticalChips';
import {
  PRIMARY_ORDER,
  PRIMARY_WEAPONS,
  SECONDARY_ORDER,
  SECONDARY_WEAPONS,
  ULTIMATES,
  ULT_ORDER,
} from '../config/weapons';
import type { GameEngine, GameOverSummary, StageClearSummary } from '../game/gameEngine';
import type {
  AceContractId,
  BountyId,
  DifficultyKey,
  PrimaryWeaponId,
  SecondaryWeaponId,
  ShipId,
  StageRank,
  TacticalChipId,
  UltId,
  UpgradeId,
} from '../game/types';
import { showBanner } from '../game/gameState';
import { drawPlayerShip } from '../renderer/shipRenderer';
import { spriteLoader } from '../renderer/spriteLoader';
import { audioSys } from '../systems/audioSystem';
import { coopSys, getUrlRoomCode } from '../systems/coopSystem';
import { getAtkMul } from '../systems/grazeFeverSystem';
import { bindInstantButton } from '../systems/inputSystem';
import { packLoader } from '../systems/packLoader';
import { saveSys } from '../systems/saveSystem';
import {
  getChipStacks,
  getEquippedChipEntries,
  rollChipChoices,
  wouldTriggerSynergy,
} from '../systems/tacticalChipSystem';

export class UIManager {
  private readonly engine: GameEngine;
  private hangarReturnScreen: 'start' | 'end' = 'start';
  private pendingStageSummary: StageClearSummary | null = null;
  private selectedPreviewChipId: TacticalChipId | null = null;
  private hasAttemptedAutoFullscreen = false;

  constructor(engine: GameEngine) {
    this.engine = engine;
    this.engine.attachUIHooks({
      onStageLoaded: () => this.onStageLoaded(),
      onSyncArmory: () => this.syncArmoryUI(),
      onUpdateUltBtn: () => this.updateUltBtn(),
      onUpdateReflectBtn: () => this.updateReflectBtn(),
      onStageClear: (summary) => this.showStageClearScreen(summary),
      onGameOver: (summary) => this.showGameOverScreen(summary),
      onPauseChanged: (paused) => {
        const btn = document.getElementById('btn-pause');
        if (btn) btn.textContent = paused ? '繼續' : '暫停';
        const pauseOverlay = document.getElementById('screen-pause');
        const showPause = paused && this.engine.state.running;
        if (pauseOverlay) {
          pauseOverlay.classList.toggle('hidden', !showPause);
        }
        const thumbBar = document.getElementById('thumb-action-bar');
        if (thumbBar) {
          thumbBar.classList.toggle('hidden', showPause);
        }
        this.syncPauseOverlayUI();
      },
      onGamepadChanged: (connected) => {
        this.syncGamepadUI(connected);
      },
      onReturnToLobby: () => this.showStartScreen(),
    });

    this.bindStaticControls();
    this.switchLobbyTab('hangar');
    this.setupCoopCallbacks();
    this.buildArmoryUI();
    this.renderShipSelectUI();
    this.renderStartStageButtons();
    this.syncStartUltButtons();
    this.syncAudioUI();
    this.syncPauseOverlayUI();
    this.syncFullscreenButtons();
    this.syncGamepadUI(this.engine.input.isGamepadConnected());
    spriteLoader.onShipSpriteLoaded(() => this.renderShipSelectUI());
    audioSys.onStateChange(() => this.syncAudioUI());

    // ?room=XXXX one-click auto-join
    const urlRoom = getUrlRoomCode();
    if (urlRoom.length === 4) {
      const input = document.getElementById('coop-room-input') as HTMLInputElement | null;
      if (input) input.value = urlRoom;
      document.getElementById('screen-coop')?.classList.remove('hidden');
      void coopSys.joinPeerRoom(urlRoom);
    }
  }

  private syncGamepadUI(connected: boolean): void {
    const el = document.getElementById('gamepad-status');
    if (!el) return;
    el.textContent = connected ? '🎮 手把已連線' : '🎮 手把待命';
    el.classList.toggle('connected', connected);
  }

  private isGameFullscreen(): boolean {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
  }

  private requestGameFullscreen(): void {
    try {
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      if (this.isGameFullscreen()) return;
      const res = el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.();
      if (res && typeof (res as Promise<void>).catch === 'function') {
        (res as Promise<void>).catch(() => {});
      }
    } catch {
      // Silently ignore unsupported browsers (e.g. iOS Safari)
    }
  }

  private toggleGameFullscreen(): void {
    if (this.isGameFullscreen()) {
      try {
        const doc = document as Document & {
          webkitExitFullscreen?: () => Promise<void> | void;
        };
        const res = doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.();
        if (res && typeof (res as Promise<void>).catch === 'function') {
          (res as Promise<void>).catch(() => {});
        }
      } catch {
        // Silently ignore unsupported browsers
      }
    } else {
      this.requestGameFullscreen();
    }
  }

  private syncFullscreenButtons(): void {
    const label = this.isGameFullscreen() ? '⛶ 退出全螢幕' : '⛶ 全螢幕';
    const topBtn = document.getElementById('btn-fullscreen-toggle');
    if (topBtn) topBtn.textContent = label;
    const pauseBtn = document.getElementById('btn-pause-fullscreen');
    if (pauseBtn) pauseBtn.textContent = label;
  }

  private syncAudioUI(): void {
    const muteBtn = document.getElementById('btn-mute');
    if (muteBtn) muteBtn.textContent = audioSys.muted ? '🔇' : '🔊';

    const bgmInput = document.getElementById('vol-bgm') as HTMLInputElement | null;
    const bgmVal = document.getElementById('vol-bgm-val');
    const bgmPct = Math.round(audioSys.bgmVolume * 100);
    if (bgmInput) bgmInput.value = String(bgmPct);
    if (bgmVal) bgmVal.textContent = `${bgmPct}%`;

    const sfxInput = document.getElementById('vol-sfx') as HTMLInputElement | null;
    const sfxVal = document.getElementById('vol-sfx-val');
    const sfxPct = Math.round(audioSys.sfxVolume * 100);
    if (sfxInput) sfxInput.value = String(sfxPct);
    if (sfxVal) sfxVal.textContent = `${sfxPct}%`;

    const mode = audioSys.getTrackMode();
    const modeBtn = document.getElementById('btn-audio-mode');
    if (modeBtn) {
      modeBtn.textContent = mode === 'mp3' ? '音源：MP3' : '音源：合成';
      modeBtn.classList.toggle('mp3', mode === 'mp3');
    }

    const badge = document.getElementById('audio-source-badge');
    if (badge) {
      const src = audioSys.getActiveBgmSource();
      const hasMp3 =
        audioSys.getTrackStatus('normal') === 'available' ||
        audioSys.getTrackStatus('boss') === 'available';
      const isMp3 = mode === 'mp3' && (src === 'mp3' || (src === 'idle' && hasMp3));
      if (isMp3) {
        badge.textContent = 'MP3 串流';
        badge.title = '串流 taojinke-assets 128kbps 真實 MP3 背景音樂（含 0.8s Crossfade）';
      } else {
        const info = audioSys.getCurrentSynthTrackInfo();
        badge.textContent = src === 'synth' && info.overdrive ? '🔥搖滾加速' : '搖滾合成';
        badge.title = `${info.genre} · ${info.title} (${info.bpm} BPM${info.semitoneShift > 0 ? ` · +${info.semitoneShift} 半音` : ''})`;
      }
      badge.classList.toggle('mp3', isMp3);
    }

    const trackNameEl = document.getElementById('audio-track-name');
    if (trackNameEl) {
      trackNameEl.textContent =
        mode === 'mp3'
          ? audioSys.getActiveTrackTitle()
          : audioSys.getCurrentSynthTrackInfo().title;
    }
  }

  private syncPauseOverlayUI(): void {
    const offsetBtn = document.getElementById('btn-toggle-touch-offset');
    if (offsetBtn) {
      offsetBtn.textContent = `👆 指尖偏移 +48px：${saveSys.isTouchOffsetEnabled() ? '開' : '關'}`;
    }
    const coreBtn = document.getElementById('btn-toggle-hitbox-core');
    if (coreBtn) {
      coreBtn.textContent = `🎯 核心判定點：${saveSys.isHitboxCoreEnabled() ? '開' : '關'}`;
    }
    const statusEl = document.getElementById('pause-coop-status');
    if (statusEl) {
      const s = this.engine.state;
      if (s.coopActive) {
        const trackLabel =
          s.coopTrack === 'local'
            ? '軌 1 同機/手把/雙分頁'
            : s.coopTrack === 'peerjs'
              ? '軌 2 PeerJS 跨機'
              : '軌 3 WebRTC 手動 SDP';
        statusEl.textContent = `🤝 雙人合作中（${trackLabel}・2.2x 難度）`;
      } else {
        statusEl.textContent = '單人出擊模式';
      }
    }
  }

  private setupCoopCallbacks(): void {
    coopSys.setCallbacks({
      onStatus: (msg, track, role, connected) => {
        const msgEl = document.getElementById('coop-status-msg');
        if (msgEl) msgEl.textContent = msg;
        const badge = document.getElementById('coop-status-badge');
        if (badge) {
          badge.textContent = connected ? '已連線' : '未連線';
          badge.classList.toggle('mp3', connected);
        }
        const discBtn = document.getElementById('btn-coop-disconnect');
        if (discBtn) discBtn.classList.toggle('hidden', !connected && track === 'none');
        const s = this.engine.state;
        s.coopActive = connected;
        s.coopTrack = track;
        s.coopRole = role;
        if (connected) {
          s.player2.aiTakeover = false;
          s.player2.alive = true;
          s.player2.active = true;
        }
        this.syncPauseOverlayUI();
      },
      onPauseRequest: (paused) => {
        this.engine.setPausedFromRemote(paused);
      },
      onTimeoutSuggestManual: () => {
        document.getElementById('coop-timeout-hint')?.classList.remove('hidden');
      },
      onClientDisconnected: () => {
        const s = this.engine.state;
        s.player2.aiTakeover = true;
        if (s.running) {
          showBanner(s, '🤖 2P 斷線，AI 僚機已自動接管！');
        }
      },
      onHostDisconnected: () => {
        coopSys.disconnect();
        this.engine.state.coopActive = false;
        this.engine.returnToLobby();
      },
    });
  }

  private bindStaticControls(): void {
    document.getElementById('btn-portrait-dismiss')?.addEventListener('click', () => {
      const hint = document.getElementById('portrait-hint');
      if (hint) hint.style.display = 'none';
    });

    document.getElementById('btn-open-hangar-start')?.addEventListener('click', () => {
      this.openHangar('start');
    });

    document.getElementById('hangar-close-btn')?.addEventListener('click', () => {
      this.closeHangar();
    });

    document.getElementById('btn-open-bounties-start')?.addEventListener('click', () => {
      this.openBounties();
    });

    document.getElementById('bounties-close-btn')?.addEventListener('click', () => {
      this.closeBounties();
    });

    document.getElementById('bounties-open-hangar-btn')?.addEventListener('click', () => {
      document.getElementById('screen-bounties')?.classList.add('hidden');
      this.openHangar('start');
    });

    document.getElementById('btn-bounties-claim-all')?.addEventListener('click', () => {
      const gained = saveSys.claimAllBounties();
      if (gained > 0) {
        audioSys.init();
        audioSys.powerup();
        this.renderBountiesUI();
      }
    });

    ULT_ORDER.forEach((ultId) => {
      document.getElementById(`start-ult-${ultId}`)?.addEventListener('click', () => {
        this.engine.selectStartUlt(ultId);
        this.syncStartUltButtons();
      });
    });

    (['easy', 'normal', 'hell'] as DifficultyKey[]).forEach((diffKey) => {
      document.getElementById(`btn-diff-${diffKey}`)?.addEventListener('click', () => {
        this.requestGameFullscreen();
        this.engine.startGame(diffKey);
      });
    });

    document.getElementById('btn-boss-rush')?.addEventListener('click', () => {
      this.requestGameFullscreen();
      this.engine.startBossRush();
    });

    // Armory fixed buttons
    [1, 3, 5].forEach((lv) => {
      document.getElementById(`armory-lv-${lv}`)?.addEventListener('click', () => {
        this.engine.setWeaponLv(lv);
      });
    });
    document.getElementById('armory-refill-ult')?.addEventListener('click', () => {
      this.engine.refillUltTest();
    });
    document.getElementById('armory-jump-boss')?.addEventListener('click', () => {
      document.getElementById('armory-panel')?.classList.add('hidden');
      this.engine.jumpToBossTest();
    });

    // Volume slider panel interactions (prevent dragging sliders from moving the ship)
    const audioPanel = document.getElementById('audio-panel');
    audioPanel?.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    audioPanel?.addEventListener('mousedown', (e) => e.stopPropagation());

    const bgmSlider = document.getElementById('vol-bgm') as HTMLInputElement | null;
    bgmSlider?.addEventListener('input', () => {
      audioSys.init();
      audioSys.setBgmVolume(Number(bgmSlider.value) / 100);
    });

    const sfxSlider = document.getElementById('vol-sfx') as HTMLInputElement | null;
    sfxSlider?.addEventListener('input', () => {
      audioSys.init();
      audioSys.setSfxVolume(Number(sfxSlider.value) / 100);
    });
    sfxSlider?.addEventListener('change', () => {
      audioSys.init();
      audioSys.powerup();
    });

    // Multi-touch instant HUD buttons
    bindInstantButton('btn-ult', () => this.engine.triggerPlayerUlt());
    bindInstantButton('btn-reflect', () => this.engine.triggerPlayerReflect());
    bindInstantButton('btn-ult-cycle', () => this.engine.cycleUlt());
    bindInstantButton('btn-armory', () => {
      document.getElementById('audio-panel')?.classList.add('hidden');
      document.getElementById('armory-panel')?.classList.toggle('hidden');
      this.syncArmoryUI();
    });
    bindInstantButton('btn-volume', () => {
      document.getElementById('armory-panel')?.classList.add('hidden');
      document.getElementById('audio-panel')?.classList.toggle('hidden');
      this.syncAudioUI();
    });
    bindInstantButton('btn-mute', () => {
      audioSys.toggleMute();
    });
    document.getElementById('btn-audio-mode')?.addEventListener('click', () => {
      audioSys.init();
      audioSys.toggleTrackMode();
      this.syncAudioUI();
    });
    document.getElementById('btn-audio-audition')?.addEventListener('click', () => {
      audioSys.auditionNextTrack();
      this.syncAudioUI();
    });
    bindInstantButton('btn-pause', () => {
      this.engine.togglePause();
    });

    // Pause menu overlay controls
    document.getElementById('btn-pause-resume')?.addEventListener('click', () => {
      this.engine.togglePause();
    });
    document.getElementById('btn-toggle-touch-offset')?.addEventListener('click', () => {
      saveSys.toggleTouchOffset();
      this.syncPauseOverlayUI();
    });
    document.getElementById('btn-toggle-hitbox-core')?.addEventListener('click', () => {
      saveSys.toggleHitboxCore();
      this.syncPauseOverlayUI();
    });
    document.getElementById('btn-pause-jump-boss')?.addEventListener('click', () => {
      if (this.engine.state.paused) this.engine.togglePause();
      this.engine.jumpToBossTest();
    });
    document.getElementById('btn-pause-test-bipolar')?.addEventListener('click', () => {
      this.engine.triggerBipolarResonanceTest();
    });
    document.getElementById('btn-pause-lobby')?.addEventListener('click', () => {
      this.engine.returnToLobby();
    });

    // Resume interrupted session
    document.getElementById('btn-resume-session')?.addEventListener('click', () => {
      this.engine.restoreSessionSnapshot();
    });

    // 3-Track Co-op Modal controls
    document.getElementById('btn-open-coop')?.addEventListener('click', () => {
      document.getElementById('screen-coop')?.classList.remove('hidden');
    });
    document.getElementById('btn-coop-close')?.addEventListener('click', () => {
      document.getElementById('screen-coop')?.classList.add('hidden');
    });
    document.getElementById('btn-coop-local')?.addEventListener('click', () => {
      coopSys.startLocalCoop('multitouch', 'host');
      this.engine.state.coopActive = true;
      this.engine.state.coopTrack = 'local';
      this.engine.state.coopRole = 'host';
      this.syncPauseOverlayUI();
    });
    document.getElementById('btn-coop-dualtab-host')?.addEventListener('click', () => {
      coopSys.startLocalCoop('dual_tab', 'host');
    });
    document.getElementById('btn-coop-dualtab-join')?.addEventListener('click', () => {
      coopSys.startLocalCoop('dual_tab', 'client');
    });
    document.getElementById('btn-coop-peer-host')?.addEventListener('click', async () => {
      document.getElementById('coop-timeout-hint')?.classList.add('hidden');
      const res = await coopSys.hostPeerRoom();
      if (res) {
        document.getElementById('coop-share-row')?.classList.remove('hidden');
        const disp = document.getElementById('coop-room-code-display');
        if (disp) disp.textContent = `房號：${res.code}`;
      }
    });
    document.getElementById('btn-coop-copy-link')?.addEventListener('click', async () => {
      if (!coopSys.shareLink) return;
      try {
        await navigator.clipboard.writeText(coopSys.shareLink);
        const btn = document.getElementById('btn-coop-copy-link');
        if (btn) btn.textContent = '✅ 已複製連結';
        window.setTimeout(() => {
          if (btn) btn.textContent = '📋 複製邀請連結';
        }, 1800);
      } catch {
        // Fallback: select room input
        const input = document.getElementById('coop-room-input') as HTMLInputElement | null;
        if (input) {
          input.value = coopSys.shareLink;
          input.select();
        }
      }
    });
    document.getElementById('btn-coop-peer-join')?.addEventListener('click', async () => {
      document.getElementById('coop-timeout-hint')?.classList.add('hidden');
      const input = document.getElementById('coop-room-input') as HTMLInputElement | null;
      await coopSys.joinPeerRoom(input?.value || '');
    });
    document.getElementById('btn-coop-sdp-offer')?.addEventListener('click', async () => {
      const box = document.getElementById('coop-sdp-box') as HTMLTextAreaElement | null;
      const code = await coopSys.createManualOffer();
      if (box) {
        box.value = code;
        box.select();
      }
      try {
        await navigator.clipboard.writeText(code);
      } catch {
        // ignore clipboard denial
      }
    });
    document.getElementById('btn-coop-sdp-answer')?.addEventListener('click', async () => {
      const box = document.getElementById('coop-sdp-box') as HTMLTextAreaElement | null;
      if (!box || !box.value.trim()) return;
      const answer = await coopSys.acceptManualOfferAndCreateAnswer(box.value);
      box.value = answer;
      box.select();
      try {
        await navigator.clipboard.writeText(answer);
      } catch {
        // ignore clipboard denial
      }
    });
    document.getElementById('btn-coop-sdp-finish')?.addEventListener('click', async () => {
      const box = document.getElementById('coop-sdp-box') as HTMLTextAreaElement | null;
      if (!box || !box.value.trim()) return;
      await coopSys.completeManualAnswer(box.value);
    });
    document.getElementById('btn-coop-disconnect')?.addEventListener('click', () => {
      coopSys.disconnect();
      this.engine.state.coopActive = false;
      this.engine.state.coopTrack = 'none';
      this.engine.state.coopRole = 'solo';
      document.getElementById('coop-share-row')?.classList.add('hidden');
      document.getElementById('coop-timeout-hint')?.classList.add('hidden');
      this.syncPauseOverlayUI();
    });

    // v16.2: 3-Tab Lobby Switching
    document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab as 'hangar' | 'sortie' | 'social' | undefined;
        if (tab) this.switchLobbyTab(tab);
      });
    });

    // v16.2: Endless Abyss sortie button
    document.getElementById('btn-endless')?.addEventListener('click', () => {
      this.requestGameFullscreen();
      this.engine.startEndless(this.engine.state.diffKey);
    });

    // v16.5: Hangar next-step button -> Sortie tab
    document.getElementById('btn-hangar-next-sortie')?.addEventListener('click', () => {
      this.switchLobbyTab('sortie');
    });

    // v16.5: Auto-fullscreen on first lobby interaction (once)
    document.getElementById('screen-start')?.addEventListener('click', () => {
      if (!this.hasAttemptedAutoFullscreen) {
        this.hasAttemptedAutoFullscreen = true;
        this.requestGameFullscreen();
      }
    });

    // v16.5: Manual fullscreen toggles (top toolbar + pause menu)
    document.getElementById('btn-fullscreen-toggle')?.addEventListener('click', () => {
      this.toggleGameFullscreen();
    });
    document.getElementById('btn-pause-fullscreen')?.addEventListener('click', () => {
      this.toggleGameFullscreen();
    });
    document.addEventListener('fullscreenchange', () => this.syncFullscreenButtons());
    document.addEventListener('webkitfullscreenchange', () => this.syncFullscreenButtons());

    // v16.2: In-game primary weapon form cycle button
    if (document.getElementById('btn-weapon-cycle')) {
      bindInstantButton('btn-weapon-cycle', () => {
        if (this.engine.state.running && !this.engine.state.paused) {
          this.engine.cyclePrimaryForm();
        }
      });
    }

    // v16.2: Top-right mini FPS toggle button
    const fpsBtn = document.getElementById('btn-fps-toggle');
    if (fpsBtn) {
      const syncFpsBtn = () => {
        const on = saveSys.isFpsEnabled();
        fpsBtn.textContent = on ? '📊 FPS:開' : '📊 FPS';
        fpsBtn.style.borderColor = on ? '#4ade80' : '';
      };
      syncFpsBtn();
      fpsBtn.addEventListener('click', () => {
        saveSys.toggleFps();
        syncFpsBtn();
      });
    }

    this.renderAceContractButtons();
    document.getElementById('btn-chip-confirm')?.addEventListener('click', () => {
      this.confirmChipSelection();
    });
  }

  private switchLobbyTab(tab: 'hangar' | 'sortie' | 'social'): void {
    document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    const panels: Record<'hangar' | 'sortie' | 'social', string> = {
      hangar: 'lobby-tab-hangar',
      sortie: 'lobby-tab-sortie',
      social: 'lobby-tab-social',
    };
    (Object.keys(panels) as Array<'hangar' | 'sortie' | 'social'>).forEach((k) => {
      document.getElementById(panels[k])?.classList.toggle('hidden', k !== tab);
    });
  }

  private renderAceContractButtons(): void {
    const row = document.getElementById('ace-contract-row');
    if (!row) return;
    const active = this.engine.state.activeContracts;
    row.innerHTML = ACE_CONTRACTS.map((c) => {
      const isOn = active.includes(c.id);
      return `<button type="button" class="contract-btn ${isOn ? 'active' : ''}" data-contract="${c.id}">
        <b>${c.icon} ${c.name}</b><br>
        <span style="color:#fca5a5;">${c.penalty}</span> → <span style="color:#86efac;">${c.reward}</span>
      </button>`;
    }).join('');
    row.querySelectorAll<HTMLButtonElement>('[data-contract]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.contract as AceContractId | undefined;
        if (!id) return;
        this.engine.toggleAceContract(id);
        this.renderAceContractButtons();
      });
    });
  }

  private syncStartUltButtons(): void {
    const selected = this.engine.state.selectedStartUlt;
    ULT_ORDER.forEach((id) => {
      document.getElementById(`start-ult-${id}`)?.classList.toggle('active', id === selected);
    });
  }

  private onStageLoaded(): void {
    document.getElementById('armory-panel')?.classList.add('hidden');
    document.getElementById('screen-start')?.classList.add('hidden');
    document.getElementById('screen-end')?.classList.add('hidden');
    document.getElementById('screen-chip-select')?.classList.add('hidden');
    document.getElementById('screen-bounties')?.classList.add('hidden');
    document.getElementById('hud-controls')?.classList.remove('hidden');
    document.getElementById('thumb-action-bar')?.classList.remove('hidden');
    const pauseBtn = document.getElementById('btn-pause');
    if (pauseBtn) pauseBtn.textContent = '暫停';
  }

  buildArmoryUI(): void {
    const pEl = document.getElementById('armory-primary');
    if (pEl) {
      pEl.innerHTML = PRIMARY_ORDER.map(
        (id) =>
          `<button class="w-btn p-${id}" id="ab-p-${id}" data-primary="${id}">${PRIMARY_WEAPONS[id].short}</button>`
      ).join('');
      pEl.addEventListener('click', (e) => {
        const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-primary]');
        if (btn?.dataset.primary) {
          this.engine.setPrimaryTest(btn.dataset.primary as PrimaryWeaponId);
        }
      });
    }

    const sEl = document.getElementById('armory-secondary');
    if (sEl) {
      sEl.innerHTML = SECONDARY_ORDER.map(
        (id) =>
          `<button class="w-btn" id="ab-s-${id}" data-secondary="${id}">${SECONDARY_WEAPONS[id].short}</button>`
      ).join('');
      sEl.addEventListener('click', (e) => {
        const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-secondary]');
        if (btn?.dataset.secondary) {
          this.engine.setSecondaryTest(btn.dataset.secondary as SecondaryWeaponId);
        }
      });
    }

    const uEl = document.getElementById('armory-ult');
    if (uEl) {
      uEl.innerHTML = ULT_ORDER.map(
        (id) =>
          `<button class="w-btn" id="ab-u-${id}" data-ult="${id}">${ULTIMATES[id].name}</button>`
      ).join('');
      uEl.addEventListener('click', (e) => {
        const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-ult]');
        if (btn?.dataset.ult) {
          this.engine.setUltTest(btn.dataset.ult as UltId);
        }
      });
    }

    const stEl = document.getElementById('armory-stages');
    if (stEl) {
      stEl.innerHTML = STAGES.map(
        (s) =>
          `<button class="w-btn" id="ab-st-${s.id}" data-stage-idx="${s.id - 1}">S${s.id} ${s.name}</button>`
      ).join('');
      stEl.addEventListener('click', (e) => {
        const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-stage-idx]');
        if (btn?.dataset.stageIdx !== undefined) {
          document.getElementById('armory-panel')?.classList.add('hidden');
          this.engine.loadStage(Number(btn.dataset.stageIdx), true);
        }
      });
    }
  }

  syncArmoryUI(): void {
    const p = this.engine.state.player;
    PRIMARY_ORDER.forEach((id) => {
      document.getElementById(`ab-p-${id}`)?.classList.toggle('active', p.primary === id);
    });
    SECONDARY_ORDER.forEach((id) => {
      document.getElementById(`ab-s-${id}`)?.classList.toggle('active', p.secondary === id);
    });
    ULT_ORDER.forEach((id) => {
      document.getElementById(`ab-u-${id}`)?.classList.toggle('active', p.ultType === id);
    });
    STAGES.forEach((s) => {
      document
        .getElementById(`ab-st-${s.id}`)
        ?.classList.toggle('active', this.engine.state.stageIdx === s.id - 1);
    });
    this.updateUltBtn();
  }

  updateUltBtn(): void {
    const p = this.engine.state.player;
    const u = ULTIMATES[p.ultType];
    const btn = document.getElementById('btn-ult');
    const label = document.getElementById('ult-label');
    const count = document.getElementById('ult-count');
    if (label) label.textContent = u.name;
    if (count) {
      count.textContent =
        p.ultStocks >= p.maxUltStocks
          ? `x${p.ultStocks} (MAX)`
          : `x${p.ultStocks} (${Math.floor(p.ultCharge)}%)`;
    }
    if (btn) {
      btn.style.borderColor = p.ultStocks > 0 ? u.color : '#64748b';
      btn.classList.toggle('disabled', p.ultStocks <= 0);
    }
  }

  updateReflectBtn(): void {
    const p = this.engine.state.player;
    const btn = document.getElementById('btn-reflect');
    const cdEl = document.getElementById('reflect-cd');
    const isActive = p.reflectTimer > 0;
    const isCooling = !isActive && p.reflectCd > 0;
    if (cdEl) {
      cdEl.textContent = isActive
        ? `反射 ${p.reflectTimer.toFixed(1)}s`
        : isCooling
          ? `${p.reflectCd.toFixed(1)}s`
          : 'READY';
    }
    if (btn) {
      btn.classList.toggle('active-field', isActive);
      btn.classList.toggle('disabled', isCooling);
    }
  }

  renderShipSelectUI(): void {
    const box = document.getElementById('ship-select-group');
    if (!box) return;
    box.innerHTML = SHIP_ORDER.map((id) => {
      const s = SHIPS[id];
      const unlocked = saveSys.isShipUnlocked(id);
      const sel = this.engine.state.selectedShip === id ? 'selected' : '';
      const lockCls = unlocked ? '' : 'locked';
      const sub = unlocked
        ? `<small>${s.desc}</small>`
        : `<span class="lock-tag">${s.lockMsg || ''}</span>`;
      return `<div class="ship-card ${s.cls} ${sel} ${lockCls}" data-ship-id="${id}">
        <canvas id="preview-${id}" class="ship-preview" width="100" height="64"></canvas>
        <div class="ship-info"><b>${unlocked ? s.name : '🔒 ' + s.name}</b>${sub}</div>
      </div>`;
    }).join('');

    box.querySelectorAll<HTMLElement>('[data-ship-id]').forEach((card) => {
      card.addEventListener('click', () => {
        const shipId = card.dataset.shipId as ShipId | undefined;
        if (shipId && this.engine.selectShip(shipId)) {
          this.renderShipSelectUI();
        }
      });
    });

    SHIP_ORDER.forEach((id) => {
      const cv = document.getElementById(`preview-${id}`) as HTMLCanvasElement | null;
      if (cv) {
        const c = cv.getContext('2d');
        if (c) {
          c.clearRect(0, 0, 100, 64);
          drawPlayerShip(c, id, 52, 32, 0, 1.2, 1.06, false, 0.25, false, 3);
        }
      }
    });
  }

  renderStartStageButtons(): void {
    const hsEl = document.getElementById('start-highscore');
    if (hsEl) hsEl.textContent = `🏆 歷史最高分：${saveSys.data.highScore.toLocaleString()}`;
    const cEl = document.getElementById('start-coins');
    if (cEl) cEl.textContent = `🪙 金幣：${saveSys.data.coins.toLocaleString()}`;
    const brEl = document.getElementById('start-bossrush-best');
    if (brEl) brEl.textContent = `🔥 魔王連戰最佳：${saveSys.data.bossRushBest} 連勝`;
    const resumeBtn = document.getElementById('btn-resume-session');
    if (resumeBtn) resumeBtn.classList.toggle('hidden', !this.engine.hasSessionSnapshot());
    this.syncBountyBadge();

    const rankColors: Record<StageRank, string> = {
      SSS: '#f43f5e',
      SS: '#c084fc',
      S: '#fbbf24',
      A: '#38bdf8',
      B: '#4ade80',
      C: '#94a3b8',
    };
    const row = document.getElementById('start-stage-row');
    if (!row) return;
    row.innerHTML = STAGES.map((s) => {
      const rk = saveSys.data.stageRanks[s.id];
      const badge = rk ? ` <b style="color:${rankColors[rk]}">[${rk}]</b>` : '';
      const activeCls = s.id === this.engine.state.selectedStartStage ? 'stage-active' : '';
      return `<button id="start-st-${s.id}" class="chip-btn ${activeCls}" data-stage-id="${s.id}">S${s.id} ${s.name}${badge}</button>`;
    }).join('');

    row.querySelectorAll<HTMLButtonElement>('[data-stage-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stId = Number(btn.dataset.stageId);
        this.engine.selectStartStage(stId);
        STAGES.forEach((s) => {
          document
            .getElementById(`start-st-${s.id}`)
            ?.classList.toggle('stage-active', s.id === stId);
        });
      });
    });
  }

  private syncBountyBadge(): void {
    const badge = document.getElementById('bounty-notif-badge');
    if (!badge) return;
    const unclaimed = saveSys.getUnclaimedBountyCount();
    badge.textContent = String(unclaimed);
    badge.classList.toggle('hidden', unclaimed <= 0);
  }

  openBounties(): void {
    document.getElementById('screen-start')?.classList.add('hidden');
    document.getElementById('screen-hangar')?.classList.add('hidden');
    document.getElementById('screen-bounties')?.classList.remove('hidden');
    this.renderBountiesUI();
  }

  closeBounties(): void {
    document.getElementById('screen-bounties')?.classList.add('hidden');
    this.renderStartStageButtons();
    document.getElementById('screen-start')?.classList.remove('hidden');
  }

  renderBountiesUI(): void {
    const coinsEl = document.getElementById('bounties-coins');
    if (coinsEl) coinsEl.textContent = `🪙 ${saveSys.data.coins.toLocaleString()}`;

    const completedCount = BOUNTY_DEFS.filter((b) => saveSys.isBountyCompleted(b.id)).length;
    const claimedCount = BOUNTY_DEFS.filter((b) => saveSys.isBountyClaimed(b.id)).length;
    const unclaimedCount = saveSys.getUnclaimedBountyCount();
    const unclaimedCoins = BOUNTY_DEFS.reduce(
      (sum, b) =>
        saveSys.isBountyCompleted(b.id) && !saveSys.isBountyClaimed(b.id)
          ? sum + b.rewardCoins
          : sum,
      0
    );

    const claimAllBtn = document.getElementById('btn-bounties-claim-all');
    if (claimAllBtn) {
      claimAllBtn.classList.toggle('hidden', unclaimedCount <= 0);
      if (unclaimedCount > 0) {
        claimAllBtn.textContent = `✨ 全部領取 (+${unclaimedCoins.toLocaleString()}🪙)`;
      }
    }

    const summaryEl = document.getElementById('bounties-summary');
    if (summaryEl) {
      summaryEl.innerHTML =
        `<span>挑戰進度：<b style="color:#4ade80;">${completedCount} / ${BOUNTY_DEFS.length}</b> 已達成 ｜ 已領取 <b>${claimedCount}</b> 項</span>` +
        `<span style="color:${unclaimedCount > 0 ? '#fde047' : '#94a3b8'};font-weight:bold;">${
          unclaimedCount > 0
            ? `🎁 有 ${unclaimedCount} 項懸賞可領取（共 +${unclaimedCoins.toLocaleString()} 🪙）`
            : '完成戰鬥目標即可解鎖高額金幣賞金！'
        }</span>`;
    }

    const listEl = document.getElementById('bounties-list');
    if (!listEl) return;

    listEl.innerHTML = BOUNTY_DEFS.map((b) => {
      const curRaw = saveSys.getBountyCurrentValue(b.id);
      const cur = Math.min(b.target, curRaw);
      const pct = Math.min(100, Math.round((cur / b.target) * 100));
      const completed = saveSys.isBountyCompleted(b.id);
      const claimed = saveSys.isBountyClaimed(b.id);
      const ready = completed && !claimed;
      const cardCls = claimed ? 'claimed' : ready ? 'ready' : '';
      const catLabel = b.category === 'daily' ? '每日挑戰' : '長期成就';
      const btnCls = claimed ? 'claimed' : ready ? 'ready' : '';
      const btnText = claimed ? '✅ 已領取' : ready ? '🪙 一鍵領取' : '進行中';

      return `<div class="bounty-card ${cardCls}">
        <div>
          <div class="bounty-card-head">
            <div class="bounty-title-row"><span>${b.icon}</span><span>${b.title}</span></div>
            <span class="bounty-cat-tag ${b.category}">${catLabel}</span>
          </div>
          <div class="bounty-desc">${b.desc}</div>
        </div>
        <div class="bounty-progress-wrap">
          <div class="bounty-progress-track">
            <div class="bounty-progress-fill" style="width:${completed ? 100 : pct}%"></div>
          </div>
          <span class="bounty-progress-text">${completed ? b.target : cur} / ${b.target}${b.unit}</span>
        </div>
        <div class="bounty-card-foot">
          <span class="bounty-reward">賞金：🪙 ${b.rewardCoins.toLocaleString()}</span>
          <button class="bounty-claim-btn ${btnCls}" ${ready ? '' : 'disabled'} data-claim-bounty="${b.id}">${btnText}</button>
        </div>
      </div>`;
    }).join('');

    listEl.querySelectorAll<HTMLButtonElement>('[data-claim-bounty]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.claimBounty as BountyId | undefined;
        if (!id) return;
        const gained = saveSys.claimBounty(id);
        if (gained > 0) {
          audioSys.init();
          audioSys.powerup();
          this.renderBountiesUI();
        }
      });
    });

    this.syncBountyBadge();
  }

  openHangar(fromScreen: 'start' | 'end'): void {
    this.hangarReturnScreen = fromScreen;
    document.getElementById('screen-start')?.classList.add('hidden');
    document.getElementById('screen-end')?.classList.add('hidden');
    document.getElementById('screen-bounties')?.classList.add('hidden');
    document.getElementById('screen-hangar')?.classList.remove('hidden');
    this.renderHangarUI();
  }

  closeHangar(): void {
    document.getElementById('screen-hangar')?.classList.add('hidden');
    if (this.hangarReturnScreen === 'end') {
      const ec = document.getElementById('end-coins-val');
      if (ec) ec.textContent = saveSys.data.coins.toLocaleString();
      document.getElementById('screen-end')?.classList.remove('hidden');
    } else {
      this.renderStartStageButtons();
      document.getElementById('screen-start')?.classList.remove('hidden');
    }
  }

  private buyUpgrade(id: UpgradeId): void {
    const lv = saveSys.getUpg(id);
    if (lv >= 10) return;
    const cost = UPGRADE_COSTS[lv];
    if (saveSys.data.coins < cost) return;
    saveSys.data.coins -= cost;
    saveSys.data.upgrades[id] = lv + 1;
    saveSys.save();
    audioSys.init();
    audioSys.powerup();
    this.renderHangarUI();
  }

  renderHangarUI(): void {
    const coinsEl = document.getElementById('hangar-coins');
    if (coinsEl) coinsEl.textContent = `🪙 ${saveSys.data.coins.toLocaleString()}`;

    const s = this.engine.state;
    const sCfg = SHIPS[s.selectedShip] || SHIPS.valkyrie;
    const bonusHp = s.selectedShip === 'seraph' ? 2 : s.selectedShip === 'crimson' ? 1 : 0;
    const totalHp =
      (DIFFICULTY[s.diffKey] || DIFFICULTY.normal).maxHp +
      bonusHp +
      Math.floor(saveSys.getUpg('hp') / 2);
    const totalAtk = Math.round(getAtkMul(s) * 100);
    const totalDef = saveSys.getUpg('def') * 3 + (s.selectedShip === 'emerald' ? 12 : 0);
    const totalSpd = Math.round((1 + saveSys.getUpg('spd') * 0.04) * 100);
    const totalUlt = Math.round(
      (1 + saveSys.getUpg('ult') * 0.08) * (s.selectedShip === 'violet' ? 1.4 : 1.0) * 100
    );

    const sb = document.getElementById('hangar-stats-bar');
    if (sb) {
      sb.innerHTML =
        `<b style="color:#fbbf24;">當前戰機【${sCfg.name}】實戰總戰力：</b>` +
        `護盾 <b>${totalHp}格</b> ｜ 攻擊 <b>${totalAtk}%</b> ｜ 格擋閃避 <b>${totalDef}%</b> ｜ 移速 <b>${totalSpd}%</b> ｜ 充能 <b>${totalUlt}%</b>`;
    }

    const listEl = document.getElementById('hangar-list');
    if (!listEl) return;
    listEl.innerHTML = UPGRADE_DEFS.map((u) => {
      const lv = saveSys.getUpg(u.id);
      const isMax = lv >= u.maxLv;
      const cost = isMax ? 0 : UPGRADE_COSTS[lv];
      const canBuy = !isMax && saveSys.data.coins >= cost;
      const pips = Array.from(
        { length: 10 },
        (_, i) => `<div class="hangar-pip ${i < lv ? 'filled' : ''}"></div>`
      ).join('');
      return `<div class="hangar-row">
        <div class="hangar-info">
          <b>${u.name} <span style="color:#fbbf24;">Lv.${lv}/10</span></b>
          <small>${u.desc(lv)}</small>
          <div class="hangar-bar">${pips}</div>
        </div>
        <button class="hangar-buy" ${canBuy ? '' : 'disabled'} data-buy-upg="${u.id}">${
        isMax ? '已達滿級' : `🪙 ${cost}`
      }</button>
      </div>`;
    }).join('');

    listEl.querySelectorAll<HTMLButtonElement>('[data-buy-upg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const upgId = btn.dataset.buyUpg as UpgradeId | undefined;
        if (upgId) this.buyUpgrade(upgId);
      });
    });
  }

  showStartScreen(): void {
    audioSys.startLobbyBgm();
    this.renderShipSelectUI();
    this.renderStartStageButtons();
    this.renderAceContractButtons();
    const endlessEl = document.getElementById('start-endless-best');
    if (endlessEl) {
      endlessEl.textContent = `♾ 深淵最佳：W${saveSys.data.endlessBestWave || 0}`;
    }
    const titlesEl = document.getElementById('start-ace-titles');
    if (titlesEl) {
      const titles = saveSys.data.aceTitles || [];
      titlesEl.textContent =
        titles.length > 0
          ? `🎖 稱號：${titles.join('・')}`
          : '🎖 稱號：尚未取得（過關達 SS/SSS 解鎖）';
    }
    document.getElementById('hud-controls')?.classList.add('hidden');
    document.getElementById('screen-pause')?.classList.add('hidden');
    document.getElementById('screen-coop')?.classList.add('hidden');
    document.getElementById('screen-end')?.classList.add('hidden');
    document.getElementById('screen-chip-select')?.classList.add('hidden');
    document.getElementById('screen-bounties')?.classList.add('hidden');
    document.getElementById('screen-start')?.classList.remove('hidden');
  }

  private showStageClearScreen(summary: StageClearSummary): void {
    document.getElementById('hud-controls')?.classList.add('hidden');
    document.getElementById('armory-panel')?.classList.add('hidden');

    if (!summary.isFinal && summary.chipChoices.length > 0) {
      this.pendingStageSummary = summary;
      this.showChipSelectScreen(summary);
      return;
    }

    this.renderStageClearSummary(summary, null);
  }

  private showChipSelectScreen(summary: StageClearSummary): void {
    this.selectedPreviewChipId = null;
    const picksLeft = Math.max(1, this.engine.state.chipPicksRemaining || 1);
    const subEl = document.getElementById('chip-select-sub');
    if (subEl) {
      subEl.textContent = `擊破【${summary.bossName}】！剩餘可選 ${picksLeft} 張（點選預覽 → 再點「確認裝備」防誤觸）`;
    }

    const previewEl = document.getElementById('chip-preview-text');
    const confirmBtn = document.getElementById('btn-chip-confirm') as HTMLButtonElement | null;
    if (previewEl) previewEl.textContent = '請先點選一張戰術晶片以預覽屬性與連鎖共鳴';
    if (confirmBtn) confirmBtn.disabled = true;

    const rarityLabels = {
      rare: 'RARE 精良',
      epic: 'EPIC 史詩',
      legendary: 'LEGENDARY 傳說',
    };

    const gridEl = document.getElementById('chip-select-grid');
    if (gridEl) {
      gridEl.innerHTML = summary.chipChoices
        .map((chipId) => {
          const def = TACTICAL_CHIPS[chipId];
          const elemMeta = CHIP_ELEMENT_META[def.element];
          const synergies = wouldTriggerSynergy(this.engine.state, chipId);
          const synBadgeHtml =
            synergies.length > 0
              ? `<div class="chip-synergy-badge">⚡ 連鎖共鳴：${synergies
                  .map((s) => `${s.icon}${s.name}`)
                  .join('・')}</div>`
              : '';
          const curStacks = getChipStacks(this.engine.state, chipId);
          const stackBadge =
            curStacks > 0
              ? `Lv.${curStacks} → Lv.${Math.min(def.maxStacks, curStacks + 1)} / ${def.maxStacks}`
              : `NEW・上限 ${def.maxStacks} 層`;
          const badgeUrl = packLoader.getBadgeDataUrl(
            chipId,
            TACTICAL_CHIP_ORDER.indexOf(chipId)
          );
          const iconHtml = badgeUrl
            ? `<img class="chip-badge-img" src="${badgeUrl}" alt="${def.name}" loading="lazy" />`
            : def.icon;
          return `<button type="button" class="tactical-chip-card rarity-${def.rarity}" data-pick-chip="${chipId}">
            <div>
              <div class="chip-card-top">
                <span class="chip-rarity-tag" style="color:${def.color};">${rarityLabels[def.rarity]}</span>
                <span class="chip-element-pill" style="background:${elemMeta.color};">${elemMeta.icon}${elemMeta.name}</span>
                <span class="chip-stack-tag">${stackBadge}</span>
              </div>
              <div class="chip-card-title" style="color:${def.color};">
                <span class="chip-card-icon">${iconHtml}</span>
                <span>【${def.name}】</span>
              </div>
              <div class="chip-card-desc">${def.summary}</div>
              <div class="chip-card-stack-note">${def.stackNote}</div>
              ${synBadgeHtml}
            </div>
            <div class="chip-card-cta">點選預覽</div>
          </button>`;
        })
        .join('');

      gridEl.querySelectorAll<HTMLButtonElement>('[data-pick-chip]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const chipId = btn.dataset.pickChip as TacticalChipId | undefined;
          if (!chipId) return;
          // 雙擊 / 再點一次同一張卡片直接裝備（防誤觸與平板備援）
          if (this.selectedPreviewChipId === chipId) {
            this.confirmChipSelection();
            return;
          }
          this.selectedPreviewChipId = chipId;
          gridEl.querySelectorAll<HTMLButtonElement>('[data-pick-chip]').forEach((el) => {
            const isSel = el.dataset.pickChip === chipId;
            el.classList.toggle('selected', isSel);
            const cta = el.querySelector('.chip-card-cta');
            if (cta) cta.textContent = isSel ? '✅ 已選取（再點一次或按確認裝備）' : '點選預覽';
          });
          const def = TACTICAL_CHIPS[chipId];
          const elemMeta = CHIP_ELEMENT_META[def.element];
          const syns = wouldTriggerSynergy(this.engine.state, chipId);
          if (previewEl) {
            previewEl.innerHTML =
              syns.length > 0
                ? `<b style="color:${def.color};">${def.icon} ${def.name}</b> [${elemMeta.name}] — ⚡ 啟動連鎖共鳴：<b style="color:#fb923c;">${syns.map((s) => `${s.icon}${s.name}（${s.desc}）`).join(' / ')}</b>`
                : `<b style="color:${def.color};">${def.icon} ${def.name}</b> [${elemMeta.name}] — ${def.summary}`;
          }
          const liveConfirmBtn = document.getElementById('btn-chip-confirm') as HTMLButtonElement | null;
          if (liveConfirmBtn) liveConfirmBtn.disabled = false;
        });
      });
    }

    const ownedEl = document.getElementById('chip-select-owned');
    if (ownedEl) {
      const owned = getEquippedChipEntries(this.engine.state);
      if (owned.length === 0) {
        ownedEl.innerHTML = `<span style="color:#94a3b8;">本局已裝備戰術晶片：尚無（挑選第一張開啟元素共鳴構築！）</span>`;
      } else {
        ownedEl.innerHTML =
          `<span style="color:#7dd3fc;font-weight:bold;">本局已裝備晶片：</span>` +
          owned
            .map((entry) => {
              const def = TACTICAL_CHIPS[entry.id];
              const em = CHIP_ELEMENT_META[def.element];
              return `<span class="chip-owned-pill" style="border-color:${def.color};">${em.icon}${def.icon} ${def.name} ×${entry.stacks}</span>`;
            })
            .join('');
      }
    }

    document.getElementById('thumb-action-bar')?.classList.add('hidden');
    document.getElementById('screen-chip-select')?.classList.remove('hidden');
  }

  private confirmChipSelection(): void {
    const chipId = this.selectedPreviewChipId;
    if (!chipId) return;
    try {
      this.engine.selectTacticalChip(chipId);
      this.engine.state.chipPicksRemaining = Math.max(
        0,
        (this.engine.state.chipPicksRemaining || 1) - 1
      );
      const pending = this.pendingStageSummary;
      if (this.engine.state.chipPicksRemaining > 0 && pending) {
        pending.chipChoices = rollChipChoices(this.engine.state, 3);
        this.showChipSelectScreen(pending);
        return;
      }
      document.getElementById('screen-chip-select')?.classList.add('hidden');
      this.engine.state.paused = false;
      this.pendingStageSummary = null;
      this.selectedPreviewChipId = null;
      if (pending) {
        pending.playerHp = this.engine.state.player.hp;
        pending.playerMaxHp = this.engine.state.player.maxHp;
        this.renderStageClearSummary(pending, chipId);
      } else {
        this.engine.advanceToNextStage();
      }
    } catch (err) {
      console.error('confirmChipSelection error:', err);
      document.getElementById('screen-chip-select')?.classList.add('hidden');
      this.engine.state.paused = false;
      this.pendingStageSummary = null;
      this.selectedPreviewChipId = null;
      this.engine.advanceToNextStage();
    }
  }

  private renderStageClearSummary(
    summary: StageClearSummary,
    pickedChipId: TacticalChipId | null
  ): void {
    const isBossRush = summary.mode === 'boss_rush';
    const isEndless = summary.mode === 'endless';
    const titleEl = document.getElementById('end-title');
    if (titleEl) {
      if (isBossRush) {
        titleEl.textContent = summary.isFinal
          ? '🏆 BOSS RUSH 20 連勝制霸！🏆'
          : `🔥 BOSS RUSH ${summary.bossRushStreak}/20 擊破！`;
      } else if (isEndless) {
        titleEl.textContent = `♾ 無盡深淵 W${summary.endlessWave - 3} 突破！`;
      } else {
        titleEl.textContent = summary.isFinal
          ? '🏆 ALL 20 STAGES CLEAR! 🏆'
          : `STAGE ${summary.stageId} CLEAR!`;
      }
    }

    const bonusStr = summary.bonusTags.length
      ? ` <span style="color:#4ade80;">(${summary.bonusTags.join('・')})</span>`
      : '';
    const unlockMsg = summary.unlockedShipName
      ? `<br><span style="color:#fde047;font-weight:bold;">🎉 隱藏戰機【${summary.unlockedShipName}】已解鎖！可至主選單選用！</span>`
      : '';
    const titleAwardHtml = summary.awardedTitle
      ? `<br><span style="color:#fde047;font-weight:bold;">🎖 獲得王牌稱號【${summary.awardedTitle}】！額外獎勵 +${summary.bonusCoins} 🪙</span>`
      : '';
    const pickedChip = pickedChipId ? TACTICAL_CHIPS[pickedChipId] : null;
    const pickedChipMsg = pickedChip
      ? `<br><span style="color:${pickedChip.color};font-weight:bold;">🧩 已裝備戰術晶片：${pickedChip.icon}【${pickedChip.name}】Lv.${getChipStacks(this.engine.state, pickedChip.id)}</span>`
      : '';

    const aceReportHtml =
      `<div class="ace-report-grid">` +
      `<div class="ace-report-cell">無傷：<b>${summary.noDamage ? '✅ 達成' : '❌'}</b></div>` +
      `<div class="ace-report-cell">擦彈：<b>${summary.grazeCount} 次</b></div>` +
      `<div class="ace-report-cell">部位破壞：<b>${summary.partsDestroyed} 座 (×${summary.partBonusMul.toFixed(2)})</b></div>` +
      `<div class="ace-report-cell">最大連擊：<b>${summary.maxCombo}</b></div>` +
      (summary.coopMvp
        ? `<div class="ace-report-cell">雙打 MVP：<b>${summary.coopMvp}</b></div>`
        : '') +
      `</div>`;

    const ownedChips = getEquippedChipEntries(this.engine.state);
    const buildSummaryHtml =
      ownedChips.length > 0
        ? `<br><span style="font-size:12px;color:#cbd5e1;">本局晶片流派：${ownedChips
            .map((c) => `${TACTICAL_CHIPS[c.id].icon}${TACTICAL_CHIPS[c.id].name}×${c.stacks}`)
            .join(' ｜ ')}</span>`
        : '';

    const statsEl = document.getElementById('end-stats');
    if (statsEl) {
      if (isBossRush) {
        const newBestTag = summary.isNewBossRushBest
          ? ' <b style="color:#fde047;">🆕 新紀錄！</b>'
          : '';
        statsEl.innerHTML =
          `擊破魔王：<b>S${summary.stageId} ${summary.bossName}</b> ｜ 評價：<b style="color:#fbbf24;font-size:20px;">${summary.rank}</b><br>` +
          `連勝：<b style="color:#fb7185;">${summary.bossRushStreak}/20</b> ｜ 最佳：<b style="color:#fbbf24;">${summary.bossRushBest}</b>${newBestTag} ｜ 金幣：<b style="color:#fde047;">+${summary.earnedCoins} 🪙</b>${bonusStr}` +
          aceReportHtml +
          titleAwardHtml +
          pickedChipMsg +
          buildSummaryHtml;
      } else if (isEndless) {
        statsEl.innerHTML =
          `擊破強化魔王：<b>${summary.bossName}</b> ｜ 評價：<b style="color:#fbbf24;font-size:20px;">${summary.rank}</b><br>` +
          `下一波次：<b style="color:#38bdf8;">W${summary.endlessWave}</b> ｜ 深淵最佳：<b>W${summary.endlessBestWave}</b> ｜ 金幣：<b style="color:#fde047;">+${summary.earnedCoins} 🪙</b>${bonusStr}` +
          aceReportHtml +
          titleAwardHtml +
          pickedChipMsg +
          buildSummaryHtml;
      } else {
        statsEl.innerHTML =
          `擊破魔王：<b>${summary.bossName}</b> ｜ 評價：<b style="color:#fbbf24;font-size:22px;">${summary.rank}</b><br>` +
          `總分：<b>${summary.score.toLocaleString()}</b> ｜ 獲得：<b style="color:#fde047;">+${summary.earnedCoins} 🪙</b>${bonusStr} (持有 <b id="end-coins-val">${summary.totalCoins.toLocaleString()}</b>)` +
          aceReportHtml +
          titleAwardHtml +
          pickedChipMsg +
          buildSummaryHtml +
          (summary.isFinal
            ? '<br><span style="color:#4ade80;font-weight:bold;">恭喜全破《雷電：蒼穹風暴》全部 20 大關卡！</span>' +
              unlockMsg
            : '');
      }
    }

    const actionsEl = document.getElementById('end-actions');
    if (actionsEl) {
      if (summary.isFinal) {
        actionsEl.innerHTML =
          `<button class="btn" id="end-btn-hangar" style="border-color:#fbbf24;background:rgba(245,158,11,0.28);">🔧 機庫改裝</button>` +
          `<button class="btn btn-normal" id="end-btn-menu">返回主選單</button>` +
          `<button class="btn ${isBossRush ? 'btn-boss-rush' : 'btn-easy'}" id="end-btn-restart">${
            isBossRush ? '🔥 再戰魔王連戰' : '從頭再挑戰'
          }</button>`;
        document.getElementById('end-btn-restart')?.addEventListener('click', () => {
          if (isBossRush) this.engine.startBossRush();
          else this.engine.startGame(this.engine.state.diffKey);
        });
      } else if (isBossRush) {
        actionsEl.innerHTML =
          `<button class="btn" id="end-btn-hangar" style="border-color:#fbbf24;background:rgba(245,158,11,0.28);">🔧 機庫改裝</button>` +
          `<button class="btn btn-boss-rush" id="end-btn-next">🔥 迎戰 S${summary.stageId + 1}：${summary.nextBossName ?? ''} ➔</button>` +
          `<button class="btn btn-normal" id="end-btn-menu">返回選單</button>`;
        document.getElementById('end-btn-next')?.addEventListener('click', () => {
          this.engine.advanceToNextStage();
        });
      } else if (isEndless) {
        actionsEl.innerHTML =
          `<button class="btn" id="end-btn-hangar" style="border-color:#fbbf24;background:rgba(245,158,11,0.28);">🔧 機庫改裝</button>` +
          `<button class="btn btn-endless" id="end-btn-next">♾ 深入 W${summary.endlessWave} ➔</button>` +
          `<button class="btn btn-normal" id="end-btn-menu">返回選單</button>`;
        document.getElementById('end-btn-next')?.addEventListener('click', () => {
          this.engine.advanceToNextStage();
        });
      } else {
        actionsEl.innerHTML =
          `<button class="btn" id="end-btn-hangar" style="border-color:#fbbf24;background:rgba(245,158,11,0.28);">🔧 機庫改裝</button>` +
          `<button class="btn btn-easy" id="end-btn-next">進入 Stage ${summary.stageId + 1}：${summary.nextStageName ?? ''} ➔</button>` +
          `<button class="btn btn-normal" id="end-btn-menu">返回選單</button>`;
        document.getElementById('end-btn-next')?.addEventListener('click', () => {
          this.engine.advanceToNextStage();
        });
      }
      document.getElementById('end-btn-hangar')?.addEventListener('click', () => {
        this.openHangar('end');
      });
      document.getElementById('end-btn-menu')?.addEventListener('click', () => {
        this.showStartScreen();
      });
    }

    document.getElementById('screen-end')?.classList.remove('hidden');
  }

  private showGameOverScreen(summary: GameOverSummary): void {
    document.getElementById('hud-controls')?.classList.add('hidden');
    document.getElementById('armory-panel')?.classList.add('hidden');
    document.getElementById('screen-chip-select')?.classList.add('hidden');

    const isBossRush = summary.mode === 'boss_rush';
    const titleEl = document.getElementById('end-title');
    if (titleEl) {
      titleEl.textContent = isBossRush ? '🔥 BOSS RUSH ENDED' : 'MISSION FAILED';
    }

    const statsEl = document.getElementById('end-stats');
    if (statsEl) {
      if (isBossRush) {
        statsEl.innerHTML =
          `止步於：<b>Stage ${summary.stageId} ${summary.stageName} 魔王</b><br>` +
          `本次連勝：<b style="color:#fb7185;">${summary.bossRushStreak} 勝</b> ｜ 歷史最佳：<b style="color:#fbbf24;">${summary.bossRushBest} 連勝</b><br>` +
          `最終分數：<b>${summary.score.toLocaleString()}</b> ｜ 補貼金幣：<b style="color:#fde047;">+${summary.earnedCoins} 🪙</b> (持有 <b id="end-coins-val">${summary.totalCoins.toLocaleString()}</b>)`;
      } else {
        statsEl.innerHTML =
          `陣亡關卡：Stage ${summary.stageId} ${summary.stageName} ｜ 難度：${summary.diffName}<br>` +
          `最終分數：<b>${summary.score.toLocaleString()}</b> ｜ 獲得金幣：<b style="color:#fde047;">+${summary.earnedCoins} 🪙</b> (持有 <b id="end-coins-val">${summary.totalCoins.toLocaleString()}</b>)`;
      }
    }

    const actionsEl = document.getElementById('end-actions');
    if (actionsEl) {
      actionsEl.innerHTML =
        `<button class="btn" id="end-btn-hangar" style="border-color:#fbbf24;background:rgba(245,158,11,0.28);">🔧 機庫改裝</button>` +
        `<button class="btn ${isBossRush ? 'btn-boss-rush' : 'btn-easy'}" id="end-btn-retry">${
          isBossRush ? '🔥 重新挑戰魔王連戰' : `重試 Stage ${summary.stageId}`
        }</button>` +
        `<button class="btn btn-normal" id="end-btn-menu">更換戰機 / 選關</button>`;
      document.getElementById('end-btn-hangar')?.addEventListener('click', () => {
        this.openHangar('end');
      });
      document.getElementById('end-btn-retry')?.addEventListener('click', () => {
        if (isBossRush) this.engine.startBossRush();
        else this.engine.loadStage(this.engine.state.stageIdx, false);
      });
      document.getElementById('end-btn-menu')?.addEventListener('click', () => {
        this.showStartScreen();
      });
    }

    document.getElementById('screen-end')?.classList.remove('hidden');
  }
}
