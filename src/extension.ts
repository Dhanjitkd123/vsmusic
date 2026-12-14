import * as vscode from 'vscode';
import { SidebarProvider } from './SidebarProvider';

declare const require: any;
declare const Buffer: any;

let ytmusic: any = null;
let rawYtdl: any = null;
let ytdlInstance: any = null;

let currentAudioUrl: string = '';
let currentStreamId: string = '';

let currentTrackTitle = '';
let currentTrackThumb = '';
let currentTrackDuration = 0;

let activeFfmpeg: any = null;
let activePassThrough: any = null;
let ramChunks: any[] = [];
let ramTotalBytes = 0;
let currentRamOffset = 0;
let currentBufferedSec = 0;
let isBufferComplete = false;
let chunkWaiters: Array<() => void> = [];

function notifyWaiters() {
    const waiters = chunkWaiters;
    chunkWaiters = [];
    for (let i = 0; i < waiters.length; i++) {
        waiters[i]();
    }
}

function clearRamBuffer() {
    if (activeFfmpeg) {
        activeFfmpeg.kill('SIGKILL');
        activeFfmpeg = null;
    }
    if (activePassThrough) {
        activePassThrough.destroy();
        activePassThrough = null;
    }
    ramChunks = [];
    ramTotalBytes = 0;
    currentRamOffset = 0;
    currentBufferedSec = 0;
    isBufferComplete = false;
    notifyWaiters();
}

export function activate(context: vscode.ExtensionContext) {
    const http = require('http');
    const stream = require('stream');
    const ffmpeg = require('fluent-ffmpeg');
    const ffmpegPath = require('ffmpeg-static');
    ffmpeg.setFfmpegPath(ffmpegPath);

    function parseTimemark(timemark: string): number {
        if (!timemark) {
            return 0;
        }
        const parts = timemark.split(':');
        if (parts.length !== 3) {
            return 0;
        }
        return (parseFloat(parts[0]) * 3600) + (parseFloat(parts[1]) * 60) + parseFloat(parts[2]);
    }

    function sliceRamBuffer(start: number, end: number): any {
        const length = (end - start) + 1;
        const out = Buffer.allocUnsafe(length);
        let copied = 0;
        let chunkOffset = 0;

        for (let i = 0; i < ramChunks.length; i++) {
            const chunk = ramChunks[i];
            const chunkEnd = chunkOffset + chunk.length;

            if (chunkEnd > start) {
                const readStart = Math.max(0, start - chunkOffset);
                const readEnd = Math.min(chunk.length, (end + 1) - chunkOffset);
                if (readEnd > readStart) {
                    chunk.copy(out, copied, readStart, readEnd);
                    copied += (readEnd - readStart);
                }
                if (copied >= length) {
                    break;
                }
            }
            chunkOffset = chunkEnd;
        }

        return out;
    }

    function startRamStream(targetUrl: string, sidebarProvider: any, offset: number, streamId: string) {
        clearRamBuffer();
        currentRamOffset = offset;

        const passThrough = new stream.PassThrough();
        activePassThrough = passThrough;

        passThrough.on('error', () => { });

        passThrough.on('data', (chunk: any) => {
            if (streamId !== currentStreamId) {
                return;
            }
            ramChunks.push(chunk);
            ramTotalBytes += chunk.length;
            notifyWaiters();
        });

        const inputOpts = [
            '-threads', '1',
            '-user_agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            '-headers', 'Range: bytes=0-\r\nConnection: keep-alive\r\n',
            '-reconnect', '1',
            '-reconnect_streamed', '1',
            '-reconnect_delay_max', '5'
        ];

        if (offset > 0) {
            inputOpts.push('-ss', offset.toString());
        }

        activeFfmpeg = ffmpeg(targetUrl)
            .inputOptions(inputOpts)
            .outputOptions(['-threads', '1'])
            .audioCodec('libmp3lame')
            .audioBitrate(128)
            .format('mp3')
            .on('progress', (progress: any) => {
                if (streamId !== currentStreamId) {
                    return;
                }
                if (progress && progress.timemark) {
                    const bufferedSeconds = parseTimemark(progress.timemark);
                    currentBufferedSec = bufferedSeconds;
                    if (sidebarProvider && sidebarProvider._view) {
                        sidebarProvider._view.webview.postMessage({ type: 'bufferUpdate', bufferedSeconds });
                    }
                }
            })
            .on('error', (err: any) => {
                if (streamId === currentStreamId) {
                    isBufferComplete = true;
                    activeFfmpeg = null;
                    notifyWaiters();
                }
                if (err) {
                    if (!err.message.includes('Output stream closed')) {
                        if (!err.message.includes('SIGKILL')) {
                            if (!err.message.includes('ffmpeg was killed')) {
                                console.error('FFmpeg RAM Stream Error:', err.message);
                            }
                        }
                    }
                }
            })
            .on('end', () => {
                if (streamId !== currentStreamId) {
                    return;
                }
                isBufferComplete = true;
                activeFfmpeg = null;
                notifyWaiters();
                if (sidebarProvider && sidebarProvider._view) {
                    sidebarProvider._view.webview.postMessage({ type: 'bufferComplete' });
                }
            });

        activeFfmpeg.pipe(passThrough);
    }

    function serveRamStream(req: any, res: any, reqId: string, byteStart: number) {
        res.writeHead(200, {
            'Access-Control-Allow-Origin': '*',
            'Content-Type': 'audio/mpeg',
            'Cache-Control': 'no-cache'
        });

        let sentBytes = Math.max(0, byteStart);
        let closed = false;

        const pump = () => {
            if (closed || res.writableEnded || res.destroyed) {
                return;
            }

            if (reqId !== currentStreamId) {
                res.end();
                return;
            }

            while (sentBytes < ramTotalBytes) {
                const end = Math.min(ramTotalBytes - 1, sentBytes + (128 * 1024) - 1);
                const slice = sliceRamBuffer(sentBytes, end);
                sentBytes = end + 1;

                const canContinue = res.write(slice);
                if (!canContinue) {
                    res.once('drain', pump);
                    return;
                }
            }

            if (isBufferComplete) {
                res.end();
                return;
            }

            chunkWaiters.push(pump);
        };

        res.once('close', () => {
            closed = true;
            const idx = chunkWaiters.indexOf(pump);
            if (idx !== -1) {
                chunkWaiters.splice(idx, 1);
            }
        });

        pump();
    }

    let globalSidebarProvider: any = null;

    const server = http.createServer((req: any, res: any) => {
        res.setHeader('Access-Control-Allow-Origin', '*');

        if (req.method === 'OPTIONS') {
            res.writeHead(200);
            res.end();
            return;
        }

        if (req.url && req.url.startsWith('/stream')) {
            const urlObj = new URL(req.url, `http://${req.headers.host}`);
            const reqId = urlObj.searchParams.get('id');
            let byteStart = 0;

            if (urlObj.searchParams.get('byteStart')) {
                byteStart = parseInt(urlObj.searchParams.get('byteStart') as string, 10) || 0;
            }

            if (reqId && reqId === currentStreamId && currentAudioUrl) {
                serveRamStream(req, res, reqId, byteStart);
                return;
            }
        }

        res.writeHead(404);
        res.end();
    });

    server.listen(0, '127.0.0.1', () => {
        const port = (server.address() as any).port;
        globalSidebarProvider = new SidebarProvider(context.extensionUri);
        context.subscriptions.push(vscode.window.registerWebviewViewProvider('vsmusic.playerView', globalSidebarProvider));

        const searchApi = vscode.commands.registerCommand('vsmusic.api.search', async (query: string) => {
            try {
                if (!ytmusic) {
                    const loadYTMusic = new Function('return import("ytmusic-api")');
                    const YTMusicModule = await loadYTMusic();
                    ytmusic = new (YTMusicModule.default || YTMusicModule)();
                    await ytmusic.initialize();
                }

                let songs: any[] = [];
                let videos: any[] = [];

                try {
                    const results = await Promise.all([
                        ytmusic.searchSongs(query).catch(() => []),
                        ytmusic.searchVideos(query).catch(() => [])
                    ]);
                    songs = results[0];
                    videos = results[1];
                } catch (e) {
                }

                const queryLower = query.toLowerCase();
                let qWords: string[] = [];

                if (queryLower) {
                    qWords = queryLower.split(' ').filter((w: string) => {
                        if (w.length > 2) {
                            return true;
                        }
                        return false;
                    });
                }

                const isRelevant = (track: any) => {
                    let title = '';
                    if (track.name) {
                        title = track.name.toLowerCase();
                    }

                    let artist = '';
                    if (track.artist) {
                        if (typeof track.artist === 'string') {
                            artist = track.artist.toLowerCase();
                        } else if (track.artist.name) {
                            artist = track.artist.name.toLowerCase();
                        }
                    } else if (track.author) {
                        if (typeof track.author === 'string') {
                            artist = track.author.toLowerCase();
                        } else if (track.author.name) {
                            artist = track.author.name.toLowerCase();
                        }
                    }

                    if (title.includes(queryLower)) {
                        return true;
                    }

                    if (artist.includes(queryLower)) {
                        return true;
                    }

                    let hasWord = false;
                    for (let i = 0; i < qWords.length; i++) {
                        if (title.includes(qWords[i])) {
                            hasWord = true;
                        }
                    }

                    if (hasWord) {
                        return true;
                    }

                    return false;
                };

                const relevantSongs = songs.filter((t: any) => isRelevant(t));
                const relevantVideos = videos.filter((t: any) => isRelevant(t));

                const grabbedIds = new Set();
                for (let i = 0; i < relevantSongs.length; i++) {
                    grabbedIds.add(relevantSongs[i].videoId);
                }
                for (let i = 0; i < relevantVideos.length; i++) {
                    grabbedIds.add(relevantVideos[i].videoId);
                }

                const irrelevantSongs = songs.filter((t: any) => {
                    if (!grabbedIds.has(t.videoId)) {
                        return true;
                    }
                    return false;
                });

                const irrelevantVideos = videos.filter((t: any) => {
                    if (!grabbedIds.has(t.videoId)) {
                        return true;
                    }
                    return false;
                });

                const theRest = [...irrelevantSongs, ...irrelevantVideos].slice(0, 8);
                const sortedResults = [...relevantSongs, ...relevantVideos, ...theRest];

                if (sortedResults) {
                    if (sortedResults.length > 0) {
                        const items = sortedResults.map((track: any) => {
                            let artistName = 'Unknown Artist';
                            if (track.artist) {
                                if (typeof track.artist === 'string') {
                                    artistName = track.artist;
                                } else if (track.artist.name) {
                                    artistName = track.artist.name;
                                } else if (track.artist[0]) {
                                    if (track.artist[0].name) {
                                        artistName = track.artist[0].name;
                                    }
                                }
                            } else if (track.author) {
                                if (typeof track.author === 'string') {
                                    artistName = track.author;
                                } else if (track.author.name) {
                                    artistName = track.author.name;
                                } else if (track.author[0]) {
                                    if (track.author[0].name) {
                                        artistName = track.author[0].name;
                                    }
                                }
                            }

                            let isVideo = false;
                            if (track.type === 'VIDEO') {
                                isVideo = true;
                            } else if (!track.artist) {
                                isVideo = true;
                            }

                            let typeTag = '🎵 ';
                            if (isVideo) {
                                typeTag = '🎬 ';
                            }

                            let thumbUrl = '';
                            if (track.thumbnails) {
                                if (track.thumbnails[0]) {
                                    if (track.thumbnails[0].url) {
                                        thumbUrl = track.thumbnails[0].url;
                                    }
                                }
                            }

                            let durationSec = 0;
                            if (typeof track.duration === 'number') {
                                durationSec = track.duration;
                            }

                            return {
                                label: track.name || track.title,
                                description: `${typeTag}${artistName}`,
                                detail: track.videoId,
                                thumb: thumbUrl,
                                duration: durationSec
                            };
                        });

                        if (globalSidebarProvider) {
                            globalSidebarProvider.sendSearchResults(items);
                        }
                    } else {
                        vscode.window.showInformationMessage('Query fell out of the world');
                    }
                } else {
                    vscode.window.showInformationMessage('Query fell out of the world');
                }
            } catch (error: any) {
                console.error(`Search error: ${error.message}`);
                vscode.window.showErrorMessage('Search hit the ground too hard');
            }
        });

        const playApi = vscode.commands.registerCommand('vsmusic.api.play', async (videoId: string, title: string, thumb: string, duration: number) => {
            try {
                if (!rawYtdl) {
                    rawYtdl = eval('require("@distube/ytdl-core")');
                    ytdlInstance = new rawYtdl.Ytdl();
                }

                const info = await ytdlInstance.getInfo(`https://www.youtube.com/watch?v=${videoId}`, {
                    requestOptions: { headers: { 'User-Agent': 'Mozilla/5.0' } }
                });

                const audioFormats = info.formats.filter((f: any) => {
                    if (f.hasAudio === true) {
                        if (f.hasVideo === false) {
                            return true;
                        }
                    }
                    return false;
                });

                audioFormats.sort((a: any, b: any) => {
                    let aBitrate = 0;
                    let bBitrate = 0;
                    if (a.audioBitrate) {
                        aBitrate = a.audioBitrate;
                    }
                    if (b.audioBitrate) {
                        bBitrate = b.audioBitrate;
                    }
                    return bBitrate - aBitrate;
                });

                if (audioFormats.length > 0 && audioFormats[0].url) {
                    currentAudioUrl = audioFormats[0].url;
                    currentStreamId = Date.now().toString();

                    let realDuration = duration;
                    if (!realDuration || realDuration <= 0) {
                        if (info.videoDetails && info.videoDetails.lengthSeconds) {
                            realDuration = parseInt(info.videoDetails.lengthSeconds, 10) || 0;
                        }
                    }

                    currentTrackTitle = title;
                    currentTrackThumb = thumb;
                    currentTrackDuration = realDuration;

                    startRamStream(currentAudioUrl, globalSidebarProvider, 0, currentStreamId);

                    if (globalSidebarProvider) {
                        globalSidebarProvider.playAudio(`http://127.0.0.1:${port}/stream?id=${currentStreamId}&byteStart=0`, title, thumb, realDuration, 0);
                    }
                } else {
                    console.error(`No playable audio-only format found for videoId: ${videoId}`);
                    vscode.window.showErrorMessage('Track was killed by [Intentional Game Design]');
                }
            } catch (e: any) {
                console.error(`Decryption Failed: ${e.message}`);
                vscode.window.showErrorMessage('Track was killed by [Intentional Game Design]');
            }
        });

        const seekApi = vscode.commands.registerCommand('vsmusic.api.seek', async (seekTime: number) => {
            if (!currentAudioUrl) {
                return;
            }

            const alreadyInRam = seekTime >= currentRamOffset && (isBufferComplete || seekTime < (currentRamOffset + currentBufferedSec - 1));

            if (alreadyInRam) {
                const byteStart = Math.max(0, Math.floor((seekTime - currentRamOffset) * 16000));
                if (globalSidebarProvider) {
                    const targetUrl = `http://127.0.0.1:${port}/stream?id=${currentStreamId}&byteStart=${byteStart}&t=${Date.now()}`;
                    globalSidebarProvider.playAudio(targetUrl, currentTrackTitle, currentTrackThumb, currentTrackDuration, seekTime);
                    if (globalSidebarProvider._view) {
                        if (isBufferComplete) {
                            globalSidebarProvider._view.webview.postMessage({ type: 'bufferComplete' });
                        } else {
                            const remBuffered = Math.max(0, (currentRamOffset + currentBufferedSec) - seekTime);
                            globalSidebarProvider._view.webview.postMessage({ type: 'bufferUpdate', bufferedSeconds: remBuffered });
                        }
                    }
                }
            } else {
                currentStreamId = Date.now().toString();
                startRamStream(currentAudioUrl, globalSidebarProvider, seekTime, currentStreamId);

                if (globalSidebarProvider) {
                    const targetUrl = `http://127.0.0.1:${port}/stream?id=${currentStreamId}&byteStart=0`;
                    globalSidebarProvider.playAudio(targetUrl, currentTrackTitle, currentTrackThumb, currentTrackDuration, seekTime);
                }
            }
        });

        const getUpNextApi = vscode.commands.registerCommand('vsmusic.api.getUpNext', async (videoId: string) => {
            try {
                if (!ytmusic) {
                    return;
                }

                let currentTrack: any;
                try {
                    currentTrack = await ytmusic.getSong(videoId);
                } catch (e) {
                    try {
                        currentTrack = await ytmusic.getVideo(videoId);
                    } catch (err) {
                        currentTrack = null;
                    }
                }

                if (!currentTrack) {
                    return;
                }

                let seedArtist = 'Unknown Artist';
                if (currentTrack.artist) {
                    if (typeof currentTrack.artist === 'string') {
                        seedArtist = currentTrack.artist;
                    } else if (currentTrack.artist.name) {
                        seedArtist = currentTrack.artist.name;
                    } else if (currentTrack.artist[0]) {
                        if (currentTrack.artist[0].name) {
                            seedArtist = currentTrack.artist[0].name;
                        }
                    }
                } else if (currentTrack.author) {
                    if (typeof currentTrack.author === 'string') {
                        seedArtist = currentTrack.author;
                    } else if (currentTrack.author.name) {
                        seedArtist = currentTrack.author.name;
                    } else if (currentTrack.author[0]) {
                        if (currentTrack.author[0].name) {
                            seedArtist = currentTrack.author[0].name;
                        }
                    }
                }

                if (seedArtist === 'Unknown Artist') {
                    return;
                }

                let songs: any[] = [];
                let videos: any[] = [];

                try {
                    const results = await Promise.all([
                        ytmusic.searchSongs(seedArtist).catch(() => []),
                        ytmusic.searchVideos(seedArtist).catch(() => [])
                    ]);
                    songs = results[0];
                    videos = results[1];
                } catch (e) {
                }

                const rawResults = [...songs, ...videos];

                if (rawResults) {
                    if (rawResults.length > 0) {
                        const items = rawResults.map((track: any) => {
                            let artistName = 'Unknown Artist';
                            if (track.artist) {
                                if (typeof track.artist === 'string') {
                                    artistName = track.artist;
                                } else if (track.artist.name) {
                                    artistName = track.artist.name;
                                } else if (track.artist[0]) {
                                    if (track.artist[0].name) {
                                        artistName = track.artist[0].name;
                                    }
                                }
                            } else if (track.author) {
                                if (typeof track.author === 'string') {
                                    artistName = track.author;
                                } else if (track.author.name) {
                                    artistName = track.author.name;
                                } else if (track.author[0]) {
                                    if (track.author[0].name) {
                                        artistName = track.author[0].name;
                                    }
                                }
                            }

                            let isVideo = false;
                            if (track.type === 'VIDEO') {
                                isVideo = true;
                            } else if (!track.artist) {
                                isVideo = true;
                            }

                            let typeTag = '🎵 ';
                            if (isVideo) {
                                typeTag = '🎬 ';
                            }

                            let thumbUrl = '';
                            if (track.thumbnails) {
                                if (track.thumbnails[0]) {
                                    if (track.thumbnails[0].url) {
                                        thumbUrl = track.thumbnails[0].url;
                                    }
                                }
                            }

                            let durationSec = 0;
                            if (typeof track.duration === 'number') {
                                durationSec = track.duration;
                            }

                            return {
                                label: track.name || track.title,
                                description: `${typeTag}${artistName}`,
                                detail: track.videoId,
                                thumb: thumbUrl,
                                duration: durationSec
                            };
                        });

                        for (let i = items.length - 1; i > 0; i--) {
                            const j = Math.floor(Math.random() * (i + 1));
                            const temp = items[i];
                            items[i] = items[j];
                            items[j] = temp;
                        }

                        if (globalSidebarProvider) {
                            if (globalSidebarProvider._view) {
                                globalSidebarProvider._view.webview.postMessage({ type: 'queueUpdate', results: items });
                            }
                        }
                    }
                }
            } catch (error: any) {
                console.error(`Up Next Error: ${error.message}`);
            }
        });

        const reloadCmd = vscode.commands.registerCommand('vsmusic.reload', () => {
            clearRamBuffer();
            currentAudioUrl = '';
            currentStreamId = '';
            currentTrackTitle = '';
            currentTrackThumb = '';
            currentTrackDuration = 0;
            ytmusic = null;
            rawYtdl = null;
            ytdlInstance = null;
            if (globalSidebarProvider) {
                globalSidebarProvider.reload();
            }
        });

        context.subscriptions.push(searchApi, playApi, seekApi, getUpNextApi, reloadCmd, {
            dispose: () => {
                clearRamBuffer();
                server.close();
            }
        });
    });
}

export function deactivate() {
    clearRamBuffer();
}

// What can I say except,"You're welcome"?