import * as vscode from 'vscode';

export class SidebarProvider implements vscode.WebviewViewProvider {
    public _view?: vscode.WebviewView;

    constructor(private readonly _extensionUri: vscode.Uri) { }

    public resolveWebviewView(webviewView: vscode.WebviewView) {
        this._view = webviewView;
        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [vscode.Uri.joinPath(this._extensionUri, 'media')]
        };
        webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);

        webviewView.webview.onDidReceiveMessage(async (data) => {
            if (data.type === 'search') {
                vscode.commands.executeCommand('vsmusic.api.search', data.query);
            } else if (data.type === 'play') {
                vscode.commands.executeCommand('vsmusic.api.play', data.videoId, data.title, data.thumb, data.duration);
            } else if (data.type === 'getUpNext') {
                vscode.commands.executeCommand('vsmusic.api.getUpNext', data.videoId);
            } else if (data.type === 'seekTarget') {
                vscode.commands.executeCommand('vsmusic.api.seek', data.time);
            }
        });
    }

    public sendSearchResults(results: any[]) {
        if (this._view) {
            this._view.webview.postMessage({ type: 'searchResults', results });
        }
    }

    public playAudio(url: string, title: string, thumb: string, duration: number, offset: number) {
        if (this._view) {
            this._view.webview.postMessage({ type: 'streamReady', url, title, thumb, duration, offset });
        }
    }

    public reload() {
        if (this._view) {
            this._view.webview.html = '';
            this._view.webview.html = this._getHtmlForWebview(this._view.webview);
        }
    }

    private _getHtmlForWebview(webview: vscode.Webview) {
        const mediaUri = (file: string) =>
            webview.asWebviewUri(vscode.Uri.joinPath(this._extensionUri, 'media', file)).toString();

        const assets = {
            spaceBg: mediaUri('space_bg.png'),
            steve: mediaUri('steve.png'),
            jukebox: mediaUri('jukebox.png'),
            musicNotes: mediaUri('music_notes.png'),
            repeater: mediaUri('repeater.png'),
            repeaterOne: mediaUri('repeater_one.png'),
            repeaterAll: mediaUri('repeater_all.png'),
            expbarBg: mediaUri('expbar_bg.png'),
            expbarPlaying: mediaUri('expbar_playing.png'),
            hotbarBg: mediaUri('hotbar_bg.png'),
            hotbarSelected: mediaUri('hotbar_selected.png'),
            mcFontOtf: mediaUri('monocraft.otf'),
            mcFontTtf: mediaUri('monocraft.ttf'),
            baseShadow: mediaUri('base_shadow.png'),
            shadowJukeboxFace: mediaUri('shadow_on_right_face_jukebox.png'),
            shadowRepeaterFace: mediaUri('shadow_on_right_face_repeaters.png'),
            shadowRightLeg: mediaUri('shadow_beside_right_leg.png'),
            shadowRightArm: mediaUri('shadow_on_right_arm.png')
        };

        return `
            <!DOCTYPE html>
            <html lang="en">
            <head>
                <meta charset="UTF-8">
                <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src ${webview.cspSource}; img-src ${webview.cspSource} https://*.ytimg.com https://*.ggpht.com https: data:; media-src http://127.0.0.1:* blob: data:;">
                <style>
                    @font-face {
                        font-family: 'Monocraft';
                        src: url("${assets.mcFontOtf}") format('opentype'),
                            url("${assets.mcFontTtf}") format('truetype');
                        font-weight: normal;
                        font-style: normal;
                    }

                    * {
                        box-sizing: border-box;
                        user-select: none;
                    }

                    html, body {
                        margin: 0;
                        padding: 0;
                        width: 100%;
                        height: 100vh;
                        overflow: hidden;
                        background: #000;
                        font-family: 'Monocraft', 'Consolas', monospace;
                        color: var(--vscode-foreground);
                        -webkit-font-smoothing: none;
                    }

                    input, button {
                        font-family: inherit;
                    }

                    .viewport {
                        position: relative;
                        width: 100%;
                        height: 100%;
                        display: flex;
                        flex-direction: column;
                        justify-content: flex-end;
                        overflow: hidden;
                    }

                    .space-bg {
                        position: absolute;
                        inset: 0;
                        width: 100%;
                        height: 100%;
                        object-fit: cover;
                        object-position: center bottom;
                        z-index: 0;
                        pointer-events: none;
                    }

                    .hud-status {
                        position: absolute;
                        top: 10px;
                        left: 8px;
                        right: 8px;
                        z-index: 15;
                        text-align: center;
                        pointer-events: none;
                        opacity: 0;
                        transition: opacity 0.25s ease;
                        font-family: 'Monocraft', 'Consolas', monospace;
                        -webkit-font-smoothing: none;
                    }

                    .hud-status.visible {
                        opacity: 1;
                    }

                    .hud-title {
                        font-size: 12px;
                        font-weight: normal;
                        letter-spacing: 0.6px;
                        color: #80FF20;
                        text-shadow: 2px 2px 0 #1b3600, -1px -1px 0 #0a1400, 1px -1px 0 #0a1400, -1px 1px 0 #0a1400;
                        white-space: nowrap;
                        overflow: hidden;
                        text-overflow: ellipsis;
                    }

                    .hud-time {
                        font-size: 11px;
                        font-weight: normal;
                        letter-spacing: 0.8px;
                        color: #80FF20;
                        text-shadow: 2px 2px 0 #1b3600, -1px -1px 0 #0a1400, 1px -1px 0 #0a1400, -1px 1px 0 #0a1400;
                        margin-top: 3px;
                    }

                    .scene-stage {
                        position: absolute;
                        left: 50%;
                        bottom: 0;
                        transform: translateX(-50%) scale(var(--scene-scale, 1));
                        transform-origin: center bottom;
                        width: 300px;
                        height: 320px;
                        z-index: 2;
                        pointer-events: none;
                    }

                    .shadow-sprite {
                        image-rendering: auto;
                        pointer-events: none;
                    }

                    #shadow-base {
                        left: -10px;
                        bottom: 129.213px;
                        width: 96px;
                        height: 44px;
                        z-index: 1;
                    }

                    #shadow-jukebox-face {
                        left: 73px;
                        bottom: 151px;
                        width: 42.5px;
                        height: 59px;
                        z-index: 2;
                    }

                    #shadow-repeater-face {
                        left: 39.5px;
                        bottom: 132px;
                        width: 40px;
                        height: 20.14px;
                        transform: rotate(-0.4deg);
                        z-index: 3;
                    }

                    #shadow-right-leg {
                        left: 97px;
                        bottom: 129.5px;
                        width: 78px;
                        height: 36px;
                        z-index: 4;
                    }

                    #shadow-right-arm {
                        left: 99.28px;
                        bottom: 150.7px;
                        width: 14.63px;
                        height: 57.8px;
                        z-index: 6;
                    }

                    .sprite {
                        position: absolute;
                        image-rendering: auto;
                        -webkit-user-drag: none;
                        pointer-events: none;
                    }

                    #jukebox {
                        left: 38px;
                        bottom: 123px;
                        width: 142px;
                        height: 142px;
                        z-index: 2;
                        transition: filter 0.15s ease;
                    }

                    #repeater {
                        left: 25px;
                        bottom: 115px;
                        width: 100px;
                        height: 100px;
                        z-index: 3;
                        transition: filter 0.15s ease;
                    }

                    #music-notes {
                        left: 79px;
                        bottom: 210px;
                        width: 38px;
                        height: 34px;
                        z-index: 4;
                        opacity: 0;
                    }

                    #music-notes.playing {
                        opacity: 1;
                        animation: floatNotes 1.8s ease-in-out infinite;
                    }

                    @keyframes floatNotes {
                        0% {
                            transform: translateY(3px) scale(0.95);
                            opacity: 0.75;
                        }
                        50% {
                            transform: translateY(-6px) scale(1.03);
                            opacity: 1;
                        }
                        100% {
                            transform: translateY(3px) scale(0.95);
                            opacity: 0.75;
                        }
                    }

                    #steve {
                        left: -8px;
                        bottom: 113px;
                        width: 275px;
                        height: 183px;
                        z-index: 5;
                    }

                    .sprite.hovered {
                        filter: brightness(1.18);
                    }

                    .hitbox {
                        position: absolute;
                        pointer-events: auto;
                        cursor: pointer;
                    }

                    #hitbox-jukebox {
                        left: 68px;
                        bottom: 162px;
                        width: 56px;
                        height: 54px;
                        z-index: 10;
                    }

                    #hitbox-repeater {
                        left: 39px;
                        bottom: 127px;
                        width: 68px;
                        height: 38px;
                        z-index: 11;
                    }

                    .mc-achievement-hover {
                        position: fixed;
                        z-index: 25;
                        pointer-events: none;
                        display: none;
                        padding: 6px 10px;
                        background: #212121;
                        color: #FFFFFF;
                        border: 2px solid #000000;
                        box-shadow: inset 0 0 0 2px #555555;
                        font-family: 'Monocraft', 'Consolas', monospace;
                        font-size: 11px;
                        line-height: 1.2;
                        white-space: nowrap;
                        text-shadow: 2px 2px 0 #141414;
                        -webkit-font-smoothing: none;
                    }

                    .mc-achievement-hover.visible {
                        display: block;
                    }

                    .mc-speech-hint {
                        position: absolute;
                        left: calc(50% + 85px);
                        bottom: 43px;
                        transform: translateX(-50%);
                        z-index: 24;
                        pointer-events: none;
                        width: 124px;
                        height: 58px;
                    }

                    .mc-speech-hint-bg {
                        position: absolute;
                        inset: 0;
                        width: 100%;
                        height: 100%;
                        shape-rendering: crispEdges;
                    }

                    .mc-speech-hint-text {
                        position: absolute;
                        top: 16px;
                        left: 51%;
                        transform: translateX(-50%);
                        z-index: 1;
                        font-family: 'Monocraft', 'Consolas', monospace;
                        font-size: 11px;
                        line-height: 1;
                        color: #FFFF55;
                        text-shadow: 2px 2px 0 #141414;
                        white-space: nowrap;
                        -webkit-font-smoothing: none;
                    }

                    .bottom-hud {
                        position: absolute;
                        left: 50%;
                        bottom: 0;
                        transform: translateX(-50%) scale(var(--scene-scale, 1));
                        transform-origin: center bottom;
                        z-index: 12;
                        width: 300px;
                        padding: 0 4px 6px 4px;
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        gap: 5px;
                    }

                    .expbar-wrapper {
                        position: relative;
                        width: 100%;
                        max-width: 300px;
                        cursor: pointer;
                        padding: 4px 0;
                    }

                    .expbar-track {
                        position: relative;
                        width: 100%;
                    }

                    .expbar-bg {
                        display: block;
                        width: 100%;
                        height: auto;
                        image-rendering: pixelated;
                    }

                    .expbar-playing {
                        position: absolute;
                        top: 0;
                        left: 0;
                        width: 100%;
                        height: 100%;
                        image-rendering: pixelated;
                        clip-path: inset(0 100% 0 0);
                        pointer-events: none;
                    }

                    .hotbar-wrapper {
                        position: relative;
                        width: 100%;
                        max-width: 300px;
                    }

                    .hotbar-bg {
                        display: block;
                        width: 100%;
                        height: auto;
                        image-rendering: pixelated;
                    }

                    .hotbar-slots {
                        position: absolute;
                        inset: 11% 1.6%;
                        display: grid;
                        grid-template-columns: repeat(9, 1fr);
                        gap: 2.2%;
                        z-index: 2;
                    }

                    .hotbar-slot {
                        position: relative;
                        width: 100%;
                        height: 100%;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        cursor: pointer;
                        overflow: hidden;
                    }

                    .hotbar-slot img {
                        width: 86%;
                        height: 86%;
                        object-fit: cover;
                        border-radius: 1px;
                        opacity: 0.72;
                        transition: opacity 0.15s ease, transform 0.15s ease;
                        -webkit-user-drag: none;
                    }

                    .hotbar-slot:hover img {
                        opacity: 1;
                        transform: scale(1.06);
                    }

                    .hotbar-slot.center-slot img {
                        opacity: 1;
                    }

                    .hotbar-selected {
                        position: absolute;
                        top: 50%;
                        left: 50%;
                        transform: translate(-50%, -50%);
                        height: 114%;
                        width: auto;
                        z-index: 3;
                        pointer-events: none;
                        image-rendering: pixelated;
                    }

                    .search-overlay {
                        position: fixed;
                        inset: 6px;
                        z-index: 30;
                        background: #C6C6C6;
                        color: #3F3F3F;
                        border: 2px solid #000000;
                        outline: 6px solid rgba(0, 0, 0, 0.65);
                        box-shadow:
                            inset 2px 2px 0 #FFFFFF,
                            inset -2px -2px 0 #555555;
                        display: none;
                        flex-direction: column;
                        padding: 10px;
                    }

                    .search-overlay.open {
                        display: flex;
                    }

                    .overlay-tabs {
                        display: flex;
                        align-items: center;
                        gap: 6px;
                        margin-bottom: 8px;
                    }

                    .tab-btn {
                        flex: 1;
                        padding: 5px 8px;
                        font-size: 11px;
                        font-weight: normal;
                        border: 2px solid #000000;
                        border-radius: 0;
                        background: #8B8B8B;
                        color: #E0E0E0;
                        text-shadow: 1px 1px 0 #3F3F3F;
                        box-shadow: inset 2px 2px 0 #A8A8A8, inset -2px -2px 0 #555555;
                        cursor: pointer;
                    }

                    .tab-btn:hover {
                        background: #9B9B9B;
                        color: #FFFFA0;
                    }

                    .tab-btn.active {
                        background: #C6C6C6;
                        color: #3F3F3F;
                        text-shadow: none;
                        box-shadow: inset 2px 2px 0 #FFFFFF, inset -2px -2px 0 #555555;
                    }

                    .btn-close {
                        background: #8B8B8B;
                        color: #FFFFFF;
                        text-shadow: 1px 1px 0 #3F3F3F;
                        border: 2px solid #000000;
                        border-radius: 0;
                        box-shadow: inset 2px 2px 0 #B5B5B5, inset -2px -2px 0 #555555;
                        width: 26px;
                        height: 26px;
                        cursor: pointer;
                        font-size: 14px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        flex-shrink: 0;
                    }

                    .btn-close:hover {
                        background: #A0A0A0;
                        color: #FFFFA0;
                    }

                    .overlay-panel {
                        display: none;
                        flex-direction: column;
                        flex: 1;
                        min-height: 0;
                    }

                    .overlay-panel.active {
                        display: flex;
                    }

                    .search-header {
                        display: flex;
                        gap: 6px;
                        align-items: center;
                        margin-bottom: 8px;
                    }

                    #search-input {
                        flex: 1;
                        width: 100%;
                        min-width: 0;
                        padding: 6px 8px;
                        background: #000000;
                        color: #FFFFFF;
                        border: 2px solid #A0A0A0;
                        border-radius: 0;
                        box-shadow: inset 2px 2px 0 #373737;
                        outline: none;
                        font-size: 11px;
                    }

                    #search-input::placeholder {
                        color: #A0A0A0;
                    }

                    #search-input:focus {
                        border-color: #FFFFFF;
                    }

                    .search-loader {
                        display: none;
                        text-align: center;
                        padding: 16px;
                        font-size: 11px;
                        color: #3F3F3F;
                    }

                    body.overlay-open .viewport {
                        visibility: hidden;
                    }

                    body.overlay-open #music-notes.playing {
                        animation-play-state: paused;
                    }

                    .scroll-wrap {
                        flex: 1;
                        min-height: 0;
                        display: flex;
                        gap: 4px;
                    }

                    .scroll-list {
                        flex: 1;
                        min-width: 0;
                        overflow-y: auto;
                        display: flex;
                        flex-direction: column;
                        gap: 3px;
                        padding: 4px;
                        background: #8B8B8B;
                        border-top: 2px solid #373737;
                        border-left: 2px solid #373737;
                        border-right: 2px solid #FFFFFF;
                        border-bottom: 2px solid #FFFFFF;
                        scrollbar-width: none !important;
                    }

                    .scroll-list::-webkit-scrollbar {
                        display: none;
                    }

                    .mc-scrollbar {
                        position: relative;
                        width: 14px;
                        flex-shrink: 0;
                        background: #8B8B8B;
                        border-top: 2px solid #373737;
                        border-left: 2px solid #373737;
                        border-right: 2px solid #FFFFFF;
                        border-bottom: 2px solid #FFFFFF;
                        overflow: hidden;
                    }

                    .mc-scrollbar-thumb {
                        position: absolute;
                        top: 0;
                        left: 0;
                        right: 0;
                        min-height: 24px;
                        background: #C6C6C6;
                        border-top: 2px solid #FFFFFF;
                        border-left: 2px solid #FFFFFF;
                        border-right: 2px solid #555555;
                        border-bottom: 2px solid #555555;
                        display: none;
                        align-items: center;
                        justify-content: center;
                        cursor: pointer;
                        will-change: transform;
                    }

                    .mc-scrollbar-thumb:hover,
                    .mc-scrollbar-thumb.dragging {
                        background: #D6D6D6;
                    }

                    .mc-scrollbar-grip {
                        width: 6px;
                        height: 9px;
                        pointer-events: none;
                        background-image: repeating-linear-gradient(
                            to bottom,
                            #7F7F7F 0px,
                            #7F7F7F 1px,
                            transparent 1px,
                            transparent 2px
                        );
                    }

                    .track-item {
                        display: flex;
                        align-items: center;
                        gap: 8px;
                        padding: 5px 6px;
                        border-radius: 0;
                        cursor: pointer;
                        background: #8B8B8B;
                        color: #FFFFFF;
                        text-shadow: 1px 1px 0 #3F3F3F;
                        border-top: 2px solid #555555;
                        border-left: 2px solid #555555;
                        border-right: 2px solid #C6C6C6;
                        border-bottom: 2px solid #C6C6C6;
                        contain: layout style paint;
                    }

                    .track-item:hover {
                        background: #A0A0A0;
                        color: #FFFFA0;
                        opacity: 1 !important;
                    }

                    .queue-item {
                        opacity: 0.9;
                        transition: opacity 0.1s ease;
                    }

                    .queue-item.playing {
                        opacity: 1;
                        background: #6B6B6B;
                        color: #80FF20;
                        text-shadow: 1px 1px 0 #1b3600;
                        border: 2px solid #FFFFFF;
                    }

                    .empty-msg {
                        padding: 20px 10px;
                        text-align: center;
                        font-size: 11px;
                        color: #E0E0E0;
                        text-shadow: 1px 1px 0 #3F3F3F;
                    }

                    .track-thumb {
                        width: 34px;
                        height: 34px;
                        border-radius: 0;
                        object-fit: cover;
                        background: #373737;
                        border: 1px solid #373737;
                        flex-shrink: 0;
                    }

                    .track-info {
                        display: flex;
                        flex-direction: column;
                        overflow: hidden;
                        flex: 1;
                    }

                    .track-title {
                        font-size: 11px;
                        font-weight: normal;
                        white-space: nowrap;
                        overflow: hidden;
                        text-overflow: ellipsis;
                    }

                    .track-artist {
                        font-size: 10px;
                        color: #D8D8D8;
                        margin-top: 2px;
                        white-space: nowrap;
                        overflow: hidden;
                        text-overflow: ellipsis;
                    }

                    .search-footer {
                        display: flex;
                        align-items: center;
                        padding-top: 8px;
                        margin-top: 8px;
                        border-top: 2px solid #555555;
                        box-shadow: inset 0 2px 0 #FFFFFF;
                    }

                    .mc-slider-wrap {
                        position: relative;
                        width: 100%;
                        height: 24px;
                        box-sizing: border-box;
                        background: #2D2D2D;
                        border: 2px solid #000000;
                        box-shadow: inset 0 2px 0 rgba(0, 0, 0, 0.35);
                        display: flex;
                        align-items: center;
                        justify-content: center;
                    }

                    #volume-slider {
                        -webkit-appearance: none;
                        appearance: none;
                        position: absolute;
                        top: -2px;
                        left: -2px;
                        width: calc(100% + 4px);
                        height: calc(100% + 4px);
                        box-sizing: border-box;
                        margin: 0;
                        padding: 0;
                        background: transparent;
                        outline: none;
                        cursor: pointer;
                        z-index: 2;
                    }

                    #volume-slider::-webkit-slider-runnable-track {
                        height: 24px;
                        background: transparent;
                    }

                    #volume-slider::-webkit-slider-thumb {
                        -webkit-appearance: none;
                        appearance: none;
                        width: 12px;
                        height: 24px;
                        box-sizing: border-box;
                        margin: 0;
                        background: #707070;
                        border: 2px solid #000000;
                        box-shadow: inset 2px 2px 0 #A8A8A8, inset -2px -2px 0 #4A4A4A;
                        cursor: pointer;
                    }

                    #volume-slider:active::-webkit-slider-thumb,
                    #volume-slider:focus-visible::-webkit-slider-thumb {
                        border-color: #FFFFFF;
                        background: #808080;
                        box-shadow: inset 1px 1px 0 #A8A8A8, inset -1px -1px 0 #4A4A4A;
                    }

                    .mc-slider-label {
                        position: relative;
                        z-index: 3;
                        pointer-events: none;
                        font-size: 11px;
                        color: #FFFFFF;
                        text-shadow: 2px 2px 0 #1E1E1E;
                        white-space: nowrap;
                    }

                    .mc-slider-wrap:hover .mc-slider-label {
                        color: #FFFFA0;
                    }

                    audio {
                        display: none;
                    }
                </style>
            </head>
            <body>
                <div class="viewport" id="viewport">
                    <img src="${assets.spaceBg}" class="space-bg" id="space-bg" alt="">

                    <div class="hud-status" id="hud-status">
                        <div class="hud-title" id="hud-title">Right-click hotbar to search</div>
                        <div class="hud-time" id="hud-time">0:00 / 0:00</div>
                    </div>

                    <div class="scene-stage">
                        <img src="${assets.baseShadow}" id="shadow-base" class="sprite shadow-sprite" alt="">
                        <img src="${assets.jukebox}" id="jukebox" class="sprite" alt="Jukebox">
                        <img src="${assets.shadowJukeboxFace}" id="shadow-jukebox-face" class="sprite shadow-sprite" alt="">
                        <img src="${assets.repeater}" id="repeater" class="sprite" alt="Repeater">
                        <img src="${assets.shadowRepeaterFace}" id="shadow-repeater-face" class="sprite shadow-sprite" alt="">
                        <img src="${assets.musicNotes}" id="music-notes" class="sprite" alt="">
                        <img src="${assets.shadowRightLeg}" id="shadow-right-leg" class="sprite shadow-sprite" alt="">
                        <img src="${assets.steve}" id="steve" class="sprite" alt="Steve">
                        <img src="${assets.shadowRightArm}" id="shadow-right-arm" class="sprite shadow-sprite" alt="">

                        <div id="hitbox-jukebox" class="hitbox"></div>
                        <div id="hitbox-repeater" class="hitbox"></div>
                    </div>

                    <div id="mc-hover-box" class="mc-achievement-hover"></div>

                    <div class="bottom-hud">
                        <div id="mc-first-rightclick-hint" class="mc-speech-hint">
                            <svg class="mc-speech-hint-bg" viewBox="0 0 62 29" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
                                <path fill="#333333" fill-opacity="0.55" d="
                                    M0 4 H58 V20 H57 V21 H56 V23
                                    H25 V25 H24 V26 H23 V27 H22 V28 H21 V29 H17 V26 H18 V23
                                    H3 V22 H2 V21 H1 V20 H0 Z
                                "/>
                                <path fill="#000000" d="
                                    M5 0 H58 V1 H59 V2 H60 V3 H61 V19 H60 V20 H59 V21 H58 V22
                                    H27 V24 H26 V25 H25 V26 H24 V27 H23 V28 H19 V25 H20 V22
                                    H5 V21 H4 V20 H3 V19 H2 V3 H3 V2 H4 V1 H5 Z
                                "/>
                                <path fill="#555555" d="
                                    M5 1 H58 V2 H59 V3 H60 V19 H59 V20 H58 V21
                                    H26 V24 H25 V25 H24 V26 H23 V27 H20 V25 H21 V21
                                    H5 V20 H4 V19 H3 V3 H4 V2 H5 Z
                                "/>
                                <path fill="#212121" d="
                                    M5 2 H58 V3 H59 V19 H58 V20
                                    H25 V24 H24 V25 H23 V26 H21 V25 H22 V20
                                    H5 V19 H4 V3 H5 Z
                                "/>
                            </svg>
                            <span class="mc-speech-hint-text">Right-click</span>
                        </div>

                        <div class="expbar-wrapper" id="expbar-wrapper">
                            <div class="expbar-track">
                                <img src="${assets.expbarBg}" class="expbar-bg" alt="">
                                <img src="${assets.expbarPlaying}" id="expbar-playing" class="expbar-playing" alt="">
                            </div>
                        </div>

                        <div class="hotbar-wrapper" id="hotbar-wrapper">
                            <img src="${assets.hotbarBg}" class="hotbar-bg" alt="">
                            <div class="hotbar-slots" id="hotbar-slots"></div>
                            <img src="${assets.hotbarSelected}" class="hotbar-selected" alt="">
                        </div>
                    </div>
                </div>

                <div class="search-overlay" id="search-overlay">
                    <div class="overlay-tabs">
                        <button class="tab-btn active" id="tab-search">Search</button>
                        <button class="tab-btn" id="tab-playlist">Playlist</button>
                        <button class="btn-close" id="btn-close-search" title="Close (Esc)">×</button>
                    </div>

                    <div class="overlay-panel active" id="panel-search">
                        <div class="search-header">
                            <input type="text" id="search-input" placeholder="Search YouTube Music...">
                        </div>
                        <div class="search-loader" id="search-loader">Searching...</div>
                        <div class="scroll-wrap">
                            <div class="scroll-list" id="search-results"></div>
                            <div class="mc-scrollbar" id="search-scrollbar">
                                <div class="mc-scrollbar-thumb" id="search-thumb">
                                    <div class="mc-scrollbar-grip"></div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="overlay-panel" id="panel-playlist">
                        <div class="scroll-wrap">
                            <div class="scroll-list" id="playlist-results">
                                <div class="empty-msg">Playlist is empty. Search and play a track to build a queue.</div>
                            </div>
                            <div class="mc-scrollbar" id="playlist-scrollbar">
                                <div class="mc-scrollbar-thumb" id="playlist-thumb">
                                    <div class="mc-scrollbar-grip"></div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="search-footer">
                        <div class="mc-slider-wrap">
                            <input type="range" id="volume-slider" min="0" max="1" step="0.01" value="1">
                            <span class="mc-slider-label" id="volume-label">Volume: 100%</span>
                        </div>
                    </div>
                </div>

                <audio id="audio-player"></audio>

                <script>
                    const vscode = acquireVsCodeApi();

                    const viewportEl = document.getElementById('viewport');
                    const spaceBgEl = document.getElementById('space-bg');
                    const BASE_BG_HEIGHT = 770;

                    function syncSceneWithBg() {
                        const natW = spaceBgEl.naturalWidth;
                        const natH = spaceBgEl.naturalHeight;
                        const vpW = viewportEl.clientWidth;
                        const vpH = viewportEl.clientHeight;
                        if (!natW || !natH || !vpW || !vpH) {
                            return;
                        }
                        const coverScale = Math.max(vpW / natW, vpH / natH);
                        const bgRenderedHeight = natH * coverScale;
                        const sceneScale = bgRenderedHeight / BASE_BG_HEIGHT;
                        document.documentElement.style.setProperty('--scene-scale', String(sceneScale));
                    }

                    spaceBgEl.addEventListener('load', syncSceneWithBg);
                    if (spaceBgEl.complete) {
                        syncSceneWithBg();
                    }
                    new ResizeObserver(syncSceneWithBg).observe(viewportEl);
                    window.addEventListener('resize', syncSceneWithBg);

                    const REPEATER_SPRITES = [
                        "${assets.repeater}",
                        "${assets.repeaterOne}",
                        "${assets.repeaterAll}"
                    ];
                    const REPEATER_TITLES = [
                        "Repeat: Off",
                        "Repeat: One",
                        "Repeat: All"
                    ];
                    const JUKEBOX_TITLE = "Play / Pause";

                    const audio = document.getElementById('audio-player');
                    const jukeboxEl = document.getElementById('jukebox');
                    const musicNotesEl = document.getElementById('music-notes');
                    const repeaterEl = document.getElementById('repeater');
                    const hitboxJukebox = document.getElementById('hitbox-jukebox');
                    const hitboxRepeater = document.getElementById('hitbox-repeater');
                    const mcFirstRightClickHint = document.getElementById('mc-first-rightclick-hint');
                    const mcHoverBox = document.getElementById('mc-hover-box');

                    function dismissRightClickHint() {
                        if (mcFirstRightClickHint) {
                            mcFirstRightClickHint.remove();
                        }
                    }

                    const expbarWrapper = document.getElementById('expbar-wrapper');
                    const expbarPlaying = document.getElementById('expbar-playing');
                    const hotbarWrapper = document.getElementById('hotbar-wrapper');
                    const hotbarSlotsEl = document.getElementById('hotbar-slots');

                    const hudStatus = document.getElementById('hud-status');
                    const hudTitle = document.getElementById('hud-title');
                    const hudTime = document.getElementById('hud-time');

                    const searchOverlay = document.getElementById('search-overlay');
                    const tabSearch = document.getElementById('tab-search');
                    const tabPlaylist = document.getElementById('tab-playlist');
                    const panelSearch = document.getElementById('panel-search');
                    const panelPlaylist = document.getElementById('panel-playlist');
                    const searchInput = document.getElementById('search-input');
                    const btnCloseSearch = document.getElementById('btn-close-search');
                    const searchLoader = document.getElementById('search-loader');
                    const searchResultsEl = document.getElementById('search-results');
                    const playlistResultsEl = document.getElementById('playlist-results');
                    const volumeSlider = document.getElementById('volume-slider');
                    const volumeLabel = document.getElementById('volume-label');

                    function createTrackElement(track, extraClass, artistPrefix) {
                        const div = document.createElement('div');
                        div.className = extraClass ? ('track-item ' + extraClass) : 'track-item';

                        const img = document.createElement('img');
                        img.className = 'track-thumb';
                        img.loading = 'lazy';
                        img.decoding = 'async';
                        img.src = track.thumb || '';
                        img.addEventListener('error', () => {
                            img.style.display = 'none';
                        });

                        const info = document.createElement('div');
                        info.className = 'track-info';

                        const titleEl = document.createElement('div');
                        titleEl.className = 'track-title';
                        titleEl.textContent = track.label || '';

                        const artistEl = document.createElement('div');
                        artistEl.className = 'track-artist';
                        artistEl.textContent = (artistPrefix || '') + (track.description || '');

                        info.appendChild(titleEl);
                        info.appendChild(artistEl);
                        div.appendChild(img);
                        div.appendChild(info);
                        return div;
                    }

                    function bindMcScrollbar(listEl, trackEl, thumbEl) {
                        let isDragging = false;
                        let startY = 0;
                        let startScrollTop = 0;
                        let cachedMaxScroll = 0;
                        let cachedMaxThumb = 0;

                        function syncThumbPosition() {
                            const maxScroll = listEl.scrollHeight - listEl.clientHeight;
                            if (maxScroll <= 0) {
                                return;
                            }
                            const maxThumb = trackEl.clientHeight - thumbEl.offsetHeight;
                            const top = (listEl.scrollTop / maxScroll) * maxThumb;
                            thumbEl.style.transform = 'translate3d(0, ' + top + 'px, 0)';
                        }

                        function update() {
                            const scrollH = listEl.scrollHeight;
                            const clientH = listEl.clientHeight;
                            const trackH = trackEl.clientHeight;

                            if (scrollH <= clientH || trackH <= 0) {
                                thumbEl.style.display = 'none';
                                return;
                            }

                            const thumbH = Math.max(24, Math.round((clientH / scrollH) * trackH));
                            thumbEl.style.height = thumbH + 'px';
                            thumbEl.style.display = 'flex';
                            syncThumbPosition();
                        }

                        listEl.addEventListener('scroll', () => {
                            if (!isDragging) {
                                syncThumbPosition();
                            }
                        }, { passive: true });

                        thumbEl.addEventListener('pointerdown', (e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            cachedMaxScroll = listEl.scrollHeight - listEl.clientHeight;
                            cachedMaxThumb = trackEl.clientHeight - thumbEl.offsetHeight;
                            if (cachedMaxScroll <= 0 || cachedMaxThumb <= 0) {
                                return;
                            }
                            isDragging = true;
                            startY = e.clientY;
                            startScrollTop = listEl.scrollTop;
                            thumbEl.classList.add('dragging');
                            thumbEl.setPointerCapture(e.pointerId);
                        });

                        thumbEl.addEventListener('pointermove', (e) => {
                            if (!isDragging) {
                                return;
                            }
                            const deltaY = e.clientY - startY;
                            let nextScroll = startScrollTop + (deltaY / cachedMaxThumb) * cachedMaxScroll;
                            if (nextScroll < 0) {
                                nextScroll = 0;
                            } else if (nextScroll > cachedMaxScroll) {
                                nextScroll = cachedMaxScroll;
                            }
                            listEl.scrollTop = nextScroll;
                            const thumbTop = (nextScroll / cachedMaxScroll) * cachedMaxThumb;
                            thumbEl.style.transform = 'translate3d(0, ' + thumbTop + 'px, 0)';
                        });

                        const stopDrag = () => {
                            if (isDragging) {
                                isDragging = false;
                                thumbEl.classList.remove('dragging');
                            }
                        };

                        thumbEl.addEventListener('pointerup', stopDrag);
                        thumbEl.addEventListener('pointercancel', stopDrag);

                        trackEl.addEventListener('pointerdown', (e) => {
                            if (e.target !== trackEl) {
                                return;
                            }
                            const maxScroll = listEl.scrollHeight - listEl.clientHeight;
                            const maxThumb = trackEl.clientHeight - thumbEl.offsetHeight;
                            if (maxScroll <= 0 || maxThumb <= 0) {
                                return;
                            }
                            const rect = trackEl.getBoundingClientRect();
                            let targetThumb = e.clientY - rect.top - (thumbEl.offsetHeight / 2);
                            if (targetThumb < 0) {
                                targetThumb = 0;
                            } else if (targetThumb > maxThumb) {
                                targetThumb = maxThumb;
                            }
                            listEl.scrollTop = (targetThumb / maxThumb) * maxScroll;
                            syncThumbPosition();
                        });

                        new ResizeObserver(update).observe(listEl);
                        return { update };
                    }

                    const searchScroll = bindMcScrollbar(
                        searchResultsEl,
                        document.getElementById('search-scrollbar'),
                        document.getElementById('search-thumb')
                    );
                    const playlistScroll = bindMcScrollbar(
                        playlistResultsEl,
                        document.getElementById('playlist-scrollbar'),
                        document.getElementById('playlist-thumb')
                    );

                    let searchData = [];
                    let queueData = [];
                    let currentQueueIndex = -1;
                    let currentTrack = null;

                    let trackDuration = 0;
                    let currentSeekOffset = 0;
                    let loopState = 0;
                    let isDraggingExp = false;

                    function positionHoverBox(clientX, clientY) {
                        const pad = 8;
                        const offsetX = 10;
                        const offsetY = -28;
                        const boxW = mcHoverBox.offsetWidth || 100;
                        const boxH = mcHoverBox.offsetHeight || 24;

                        let left = clientX + offsetX;
                        let top = clientY + offsetY;

                        if (left + boxW > window.innerWidth - pad) {
                            left = window.innerWidth - boxW - pad;
                        }
                        if (left < pad) {
                            left = pad;
                        }
                        if (top < pad) {
                            top = clientY + 14;
                        }
                        if (top + boxH > window.innerHeight - pad) {
                            top = window.innerHeight - boxH - pad;
                        }

                        mcHoverBox.style.left = left + 'px';
                        mcHoverBox.style.top = top + 'px';
                    }

                    function showHoverBox(text, e) {
                        mcHoverBox.textContent = text;
                        mcHoverBox.classList.add('visible');
                        positionHoverBox(e.clientX, e.clientY);
                    }

                    function hideHoverBox() {
                        mcHoverBox.classList.remove('visible');
                    }

                    function formatTime(seconds) {
                        if (isNaN(seconds) || seconds < 0) {
                            return "0:00";
                        }
                        const m = Math.floor(seconds / 60);
                        const s = Math.floor(seconds % 60);
                        let sStr = s.toString();
                        if (s < 10) {
                            sStr = "0" + s;
                        }
                        return m + ":" + sStr;
                    }

                    function updateXpBar(absoluteTime) {
                        let pct = 0;
                        if (trackDuration > 0) {
                            pct = (absoluteTime / trackDuration) * 100;
                        }
                        if (pct < 0) {
                            pct = 0;
                        }
                        if (pct > 100) {
                            pct = 100;
                        }
                        const rightInset = 100 - pct;
                        expbarPlaying.style.clipPath = \`inset(0 \${rightInset}% 0 0)\`;
                        hudTime.textContent = formatTime(absoluteTime) + " / " + formatTime(trackDuration);
                    }

                    function renderHotbar() {
                        hotbarSlotsEl.innerHTML = '';
                        for (let slot = 0; slot < 9; slot++) {
                            const div = document.createElement('div');
                            div.className = 'hotbar-slot';
                            if (slot === 4) {
                                div.classList.add('center-slot');
                            }

                            const queueIdx = currentQueueIndex + (slot - 4);
                            if (currentQueueIndex !== -1 && queueIdx >= 0 && queueIdx < queueData.length) {
                                const track = queueData[queueIdx];
                                if (track.thumb) {
                                    const img = document.createElement('img');
                                    img.src = track.thumb;
                                    img.alt = track.label || '';
                                    div.appendChild(img);
                                }
                                div.onclick = () => {
                                    currentQueueIndex = queueIdx;
                                    currentTrack = queueData[queueIdx];
                                    triggerPlay(currentTrack, false);
                                };
                            }
                            hotbarSlotsEl.appendChild(div);
                        }
                    }

                    function renderPlaylist() {
                        if (queueData.length > 0) {
                            tabPlaylist.textContent = 'Playlist (' + queueData.length + ')';
                        } else {
                            tabPlaylist.textContent = 'Playlist';
                        }

                        playlistResultsEl.innerHTML = '';
                        if (currentQueueIndex === -1 || queueData.length === 0) {
                            const emptyDiv = document.createElement('div');
                            emptyDiv.className = 'empty-msg';
                            emptyDiv.textContent = 'Playlist is empty. Search and play a track to build a queue.';
                            playlistResultsEl.appendChild(emptyDiv);
                            playlistScroll.update();
                            return;
                        }

                        for (let i = 0; i < queueData.length; i++) {
                            const track = queueData[i];
                            const isPlaying = (i === currentQueueIndex);

                            let stateClass = 'queue-item';
                            let prefix = '';
                            if (isPlaying) {
                                stateClass = 'queue-item playing';
                                prefix = '▶ Playing Now • ';
                            }

                            const div = createTrackElement(track, stateClass, prefix);
                            div.onclick = () => {
                                currentQueueIndex = i;
                                currentTrack = queueData[i];
                                closeSearchMenu();
                                triggerPlay(currentTrack, false);
                            };
                            playlistResultsEl.appendChild(div);
                        }
                        playlistScroll.update();
                    }

                    function switchTab(tabName) {
                        if (tabName === 'playlist') {
                            tabSearch.classList.remove('active');
                            panelSearch.classList.remove('active');
                            tabPlaylist.classList.add('active');
                            panelPlaylist.classList.add('active');
                            renderPlaylist();
                        } else {
                            tabPlaylist.classList.remove('active');
                            panelPlaylist.classList.remove('active');
                            tabSearch.classList.add('active');
                            panelSearch.classList.add('active');
                            searchInput.focus();
                            searchScroll.update();
                        }
                    }

                    function openSearchMenu() {
                        hideHoverBox();
                        document.body.classList.add('overlay-open');
                        searchOverlay.classList.add('open');
                        if (panelPlaylist.classList.contains('active')) {
                            renderPlaylist();
                        } else {
                            searchInput.focus();
                        }
                        searchScroll.update();
                        playlistScroll.update();
                    }

                    function closeSearchMenu() {
                        document.body.classList.remove('overlay-open');
                        searchOverlay.classList.remove('open');
                        if (audio.src) {
                            updateXpBar(currentSeekOffset + audio.currentTime);
                        }
                    }

                    tabSearch.addEventListener('click', () => {
                        switchTab('search');
                    });

                    tabPlaylist.addEventListener('click', () => {
                        switchTab('playlist');
                    });

                    hitboxJukebox.addEventListener('mouseenter', (e) => {
                        jukeboxEl.classList.add('hovered');
                        showHoverBox(JUKEBOX_TITLE, e);
                    });
                    hitboxJukebox.addEventListener('mousemove', (e) => {
                        if (mcHoverBox.classList.contains('visible')) {
                            positionHoverBox(e.clientX, e.clientY);
                        }
                    });
                    hitboxJukebox.addEventListener('mouseleave', () => {
                        jukeboxEl.classList.remove('hovered');
                        hideHoverBox();
                    });

                    hitboxRepeater.addEventListener('mouseenter', (e) => {
                        repeaterEl.classList.add('hovered');
                        showHoverBox(REPEATER_TITLES[loopState], e);
                    });
                    hitboxRepeater.addEventListener('mousemove', (e) => {
                        if (mcHoverBox.classList.contains('visible')) {
                            positionHoverBox(e.clientX, e.clientY);
                        }
                    });
                    hitboxRepeater.addEventListener('mouseleave', () => {
                        repeaterEl.classList.remove('hovered');
                        hideHoverBox();
                    });

                    hitboxJukebox.addEventListener('click', () => {
                        if (audio.src) {
                            if (audio.paused) {
                                audio.play().catch((err) => {
                                    if (err && err.name === 'AbortError') {
                                        return;
                                    }
                                    console.error('Play Failed:', err);
                                    hudTitle.textContent = 'Audio tried to swim in lava';
                                    hudStatus.classList.add('visible');
                                });
                            } else {
                                audio.pause();
                            }
                        } else {
                            openSearchMenu();
                        }
                    });

                    hitboxRepeater.addEventListener('click', (e) => {
                        loopState = (loopState + 1) % 3;
                        repeaterEl.src = REPEATER_SPRITES[loopState];
                        showHoverBox(REPEATER_TITLES[loopState], e);
                    });

                    hotbarWrapper.addEventListener('contextmenu', (e) => {
                        e.preventDefault();
                        dismissRightClickHint();
                        if (searchOverlay.classList.contains('open')) {
                            closeSearchMenu();
                        } else {
                            openSearchMenu();
                        }
                    });

                    document.addEventListener('contextmenu', (e) => {
                        if (e.target && e.target.id === 'search-input') {
                            return;
                        }
                        e.preventDefault();
                    });

                    btnCloseSearch.addEventListener('click', () => {
                        closeSearchMenu();
                    });

                    document.addEventListener('keydown', (e) => {
                        if (e.key === 'Escape' && searchOverlay.classList.contains('open')) {
                            closeSearchMenu();
                        }
                    });

                    searchInput.addEventListener('keydown', (e) => {
                        if (e.key === 'Enter' && searchInput.value.trim() !== '') {
                            searchResultsEl.innerHTML = '';
                            searchLoader.style.display = 'block';
                            vscode.postMessage({ type: 'search', query: searchInput.value.trim() });
                        }
                    });

                    volumeSlider.addEventListener('input', () => {
                        const val = parseFloat(volumeSlider.value);
                        audio.volume = val;
                        volumeLabel.textContent = 'Volume: ' + Math.round(val * 100) + '%';
                    });

                    function getSeekTimeFromEvent(e) {
                        const rect = expbarWrapper.getBoundingClientRect();
                        let ratio = (e.clientX - rect.left) / rect.width;
                        if (ratio < 0) {
                            ratio = 0;
                        }
                        if (ratio > 1) {
                            ratio = 1;
                        }
                        return Math.floor(ratio * trackDuration);
                    }

                    expbarWrapper.addEventListener('pointerdown', (e) => {
                        if (!audio.src || trackDuration <= 0) {
                            return;
                        }
                        isDraggingExp = true;
                        expbarWrapper.setPointerCapture(e.pointerId);
                        updateXpBar(getSeekTimeFromEvent(e));
                    });

                    expbarWrapper.addEventListener('pointermove', (e) => {
                        if (!isDraggingExp) {
                            return;
                        }
                        updateXpBar(getSeekTimeFromEvent(e));
                    });

                    expbarWrapper.addEventListener('pointerup', (e) => {
                        if (!isDraggingExp) {
                            return;
                        }
                        isDraggingExp = false;
                        const targetTime = getSeekTimeFromEvent(e);
                        currentSeekOffset = targetTime;
                        audio.pause();
                        updateXpBar(targetTime);
                        vscode.postMessage({ type: 'seekTarget', time: targetTime });
                    });

                    expbarWrapper.addEventListener('pointercancel', () => {
                        isDraggingExp = false;
                    });

                    audio.addEventListener('play', () => {
                        musicNotesEl.classList.add('playing');
                    });

                    audio.addEventListener('pause', () => {
                        musicNotesEl.classList.remove('playing');
                    });

                    audio.addEventListener('timeupdate', () => {
                        if (audio.src && !isDraggingExp && !searchOverlay.classList.contains('open')) {
                            const absoluteTime = currentSeekOffset + audio.currentTime;
                            updateXpBar(absoluteTime);
                        }
                    });

                    audio.addEventListener('ended', () => {
                        musicNotesEl.classList.remove('playing');
                        const absoluteTime = currentSeekOffset + audio.currentTime;

                        if (trackDuration > 0 && absoluteTime < trackDuration - 2) {
                            vscode.postMessage({ type: 'seekTarget', time: absoluteTime });
                            return;
                        }

                        if (loopState === 1) {
                            vscode.postMessage({ type: 'seekTarget', time: 0 });
                        } else if (loopState === 2) {
                            if (queueData.length > 0) {
                                currentQueueIndex = (currentQueueIndex + 1) % queueData.length;
                                currentTrack = queueData[currentQueueIndex];
                                triggerPlay(currentTrack, false);
                            }
                        } else {
                            if (currentQueueIndex + 1 < queueData.length) {
                                currentQueueIndex++;
                                currentTrack = queueData[currentQueueIndex];
                                triggerPlay(currentTrack, false);
                            }
                        }
                    });

                    audio.addEventListener('error', () => {
                        musicNotesEl.classList.remove('playing');
                        let errCode = 'Unknown';
                        if (audio.error) {
                            errCode = audio.error.code;
                        }
                        console.error('Stream Error (Code ' + errCode + ')');
                        hudTitle.textContent = 'Stream drowned';
                        hudStatus.classList.add('visible');
                    });

                    function triggerPlay(track, fetchRecommendations) {
                        if (!track || !track.detail) {
                            console.error('Unavailable track (no video ID)');
                            hudTitle.textContent = 'Track went off with a bang';
                            hudStatus.classList.add('visible');
                            return;
                        }

                        hudTitle.textContent = 'Loading: ' + track.label;
                        hudStatus.classList.add('visible');
                        renderHotbar();
                        renderPlaylist();

                        vscode.postMessage({
                            type: 'play',
                            videoId: track.detail,
                            title: track.label,
                            thumb: track.thumb,
                            duration: track.duration
                        });

                        if (fetchRecommendations) {
                            vscode.postMessage({ type: 'getUpNext', videoId: track.detail });
                        }
                    }

                    window.addEventListener('message', (event) => {
                        const message = event.data;

                        if (message.type === 'searchResults') {
                            searchLoader.style.display = 'none';
                            searchData = Array.isArray(message.results) ? message.results : [];
                            searchResultsEl.innerHTML = '';

                            for (let i = 0; i < searchData.length; i++) {
                                const track = searchData[i];
                                const div = createTrackElement(track, '', '');
                                div.onclick = () => {
                                    currentTrack = searchData[i];
                                    queueData = [currentTrack];
                                    currentQueueIndex = 0;
                                    closeSearchMenu();
                                    triggerPlay(currentTrack, true);
                                };
                                searchResultsEl.appendChild(div);
                            }
                            searchScroll.update();
                        } else if (message.type === 'queueUpdate') {
                            const incoming = Array.isArray(message.results) ? message.results : [];
                            const filtered = incoming.filter((t) => {
                                if (!t || !t.detail) {
                                    return false;
                                }
                                if (currentTrack) {
                                    if (t.detail !== currentTrack.detail) {
                                        return true;
                                    }
                                    return false;
                                }
                                return true;
                            });

                            if (currentTrack) {
                                queueData = [currentTrack, ...filtered];
                            } else {
                                queueData = [...filtered];
                            }
                            currentQueueIndex = 0;
                            renderHotbar();
                            renderPlaylist();
                        } else if (message.type === 'streamReady') {
                            hudTitle.textContent = message.title;
                            hudStatus.classList.add('visible');

                            if (message.offset !== undefined && message.offset !== null) {
                                currentSeekOffset = message.offset;
                            } else {
                                currentSeekOffset = 0;
                            }

                            trackDuration = message.duration || 0;
                            updateXpBar(currentSeekOffset);
                            renderHotbar();
                            renderPlaylist();

                            audio.src = message.url;
                            audio.currentTime = 0;
                            audio.play().catch((err) => {
                                if (err && err.name === 'AbortError') {
                                    return;
                                }
                                console.error('Play Failed:', err);
                                hudTitle.textContent = 'Audio tried to swim in lava';
                                hudStatus.classList.add('visible');
                            });
                        }
                    });

                    renderHotbar();
                    renderPlaylist();
                </script>
            </body>
            </html>
        `;
    }
}

// For love of the game.