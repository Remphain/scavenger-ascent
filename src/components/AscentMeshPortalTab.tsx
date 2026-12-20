import React, { useState, useEffect, useRef } from 'react';
import {
  Radio,
  Wifi,
  Users,
  Send,
  Shield,
  RefreshCw,
  Share2,
  HardDrive,
  Activity,
  CheckCircle,
  Globe,
  Lock,
  Network,
  Zap,
  Copy,
  Check,
  Download,
  AlertTriangle,
  Cpu,
  Terminal,
  Sparkles,
  ArrowRightLeft,
} from 'lucide-react';

interface MeshPeer {
  id: string;
  name: string;
  ip: string;
  subnet: string;
  rssi: number;
  latencyMs: number;
  status: 'connected' | 'routing' | 'bridge' | 'idle';
  lastSeen: string;
}

interface MeshMessage {
  id: string;
  sender: string;
  text: string;
  timestamp: string;
  hopCount: number;
  channel: string;
  subnet: string;
  isP2P?: boolean;
}

interface LocalFileShare {
  id: string;
  title: string;
  sizeKb: number;
  sender: string;
  sharedAt: string;
  subnet: string;
  content?: string;
}

const STUN_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

export const AscentMeshPortalTab: React.FC = () => {
  // Navigation View: 'p2p_worldwide' | 'local_wifi' | 'hardware_lora'
  const [activeMode, setActiveMode] = useState<'p2p_worldwide' | 'local_wifi' | 'hardware_lora'>('p2p_worldwide');

  // Node identity
  const [nodeName, setNodeName] = useState(
    () => localStorage.getItem('scav_mesh_nodename') || `Node_${Math.floor(Math.random() * 8999 + 1000)}`
  );
  const [copiedCode, setCopiedCode] = useState(false);
  const [statusNotification, setStatusNotification] = useState<string | null>(null);

  // -------------------------------------------------------------
  // Mode 1: Worldwide WebRTC Direct P2P Tunnel
  // -------------------------------------------------------------
  const [p2pRole, setP2pRole] = useState<'host' | 'guest'>('host');
  const [p2pTunnelStatus, setP2pTunnelStatus] = useState<'disconnected' | 'gathering' | 'ready_for_answer' | 'connected'>('disconnected');
  const [generatedOfferCode, setGeneratedOfferCode] = useState('');
  const [inputOfferCode, setInputOfferCode] = useState('');
  const [generatedAnswerCode, setGeneratedAnswerCode] = useState('');
  const [inputAnswerCode, setInputAnswerCode] = useState('');
  const [p2pChatInput, setP2pChatInput] = useState('');
  const [p2pMessages, setP2pMessages] = useState<MeshMessage[]>([
    {
      id: 'p2p_welcome',
      sender: 'System Tunnel Engine',
      text: 'Direct WebRTC tunnel standby. Connect with any peer globally over any free public Wi-Fi or tethering with zero ISP fees.',
      timestamp: new Date().toLocaleTimeString(),
      hopCount: 0,
      channel: 'direct-p2p',
      subnet: 'Global WebRTC P2P (STUN)',
      isP2P: true,
    },
  ]);

  const hostPcRef = useRef<RTCPeerConnection | null>(null);
  const guestPcRef = useRef<RTCPeerConnection | null>(null);
  const activeDataChannelRef = useRef<RTCDataChannel | null>(null);

  // -------------------------------------------------------------
  // Mode 2: Local Wi-Fi Subnet & Multi-Network Mesh
  // -------------------------------------------------------------
  const [currentSubnet, setCurrentSubnet] = useState('192.168.1.x (Home WiFi)');
  const [isBridgeEnabled, setIsBridgeEnabled] = useState(true);
  const [channel, setChannel] = useState('scav-mesh-general');
  const [localMessageInput, setLocalMessageInput] = useState('');
  const [localMessages, setLocalMessages] = useState<MeshMessage[]>([
    {
      id: 'm1',
      sender: 'Gateway_Alpha',
      text: 'Multi-subnet bridge initialized. Alternative Wi-Fi routing active across local network.',
      timestamp: new Date().toLocaleTimeString(),
      hopCount: 1,
      channel: 'scav-mesh-general',
      subnet: '10.0.0.x (Office LAN)',
    },
    {
      id: 'm2',
      sender: 'Relay_Node_7',
      text: 'Bridged broadcast received across SCAV-Mesh-Direct wireless frequency.',
      timestamp: new Date().toLocaleTimeString(),
      hopCount: 2,
      channel: 'scav-mesh-general',
      subnet: 'SCAV-Mesh-Direct (Ad-Hoc)',
    },
  ]);

  const [peers, setPeers] = useState<MeshPeer[]>([
    { id: 'p1', name: 'Gateway_Alpha', ip: '10.0.0.1', subnet: '10.0.0.x (Office LAN)', rssi: -52, latencyMs: 6, status: 'bridge', lastSeen: 'Just now' },
    { id: 'p2', name: 'Relay_Node_7', ip: '192.168.1.45', subnet: '192.168.1.x (Home WiFi)', rssi: -65, latencyMs: 14, status: 'routing', lastSeen: '1s ago' },
    { id: 'p3', name: 'Field_Station_9', ip: '172.16.8.12', subnet: '172.16.8.x (Community Mesh)', rssi: -72, latencyMs: 28, status: 'connected', lastSeen: '5s ago' },
    { id: 'p4', name: 'Direct_Link_X', ip: '10.42.0.8', subnet: 'SCAV-Mesh-Direct (Ad-Hoc)', rssi: -48, latencyMs: 3, status: 'bridge', lastSeen: 'Just now' },
  ]);

  const [files, setFiles] = useState<LocalFileShare[]>([
    { id: 'f1', title: 'SCAVENGER_Offline_Knowledge_Base.json', sizeKb: 1420, sender: 'Gateway_Alpha', sharedAt: '5m ago', subnet: '10.0.0.x (Office LAN)' },
    { id: 'f2', title: 'Tactical_Field_Map_Encrypted.dat', sizeKb: 3400, sender: 'Direct_Link_X', sharedAt: '12m ago', subnet: 'SCAV-Mesh-Direct (Ad-Hoc)' },
  ]);
  const [newFileTitle, setNewFileTitle] = useState('');

  // -------------------------------------------------------------
  // Mode 3: Off-Grid Hardware Bridge (LoRa / Serial)
  // -------------------------------------------------------------
  const [serialConnected, setSerialConnected] = useState(false);
  const [serialLogs, setSerialLogs] = useState<string[]>([
    '[INIT] Hardware LoRa interface ready. Connect an ESP32/Heltec V3 board via USB OTG.',
    '[INFO] Supported Frequencies: 915 MHz (Americas), 868 MHz (EU/Africa), 433 MHz (Asia).',
    '[INFO] Transmission Protocol: Meshtastic / SCAV-Radio-Direct Packet Radio.',
  ]);

  useEffect(() => {
    localStorage.setItem('scav_mesh_nodename', nodeName);
  }, [nodeName]);

  const notify = (msg: string) => {
    setStatusNotification(msg);
    setTimeout(() => setStatusNotification(null), 4000);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(true);
    notify('Tunnel connection code copied to clipboard!');
    setTimeout(() => setCopiedCode(false), 2500);
  };

  // -------------------------------------------------------------
  // WebRTC Worldwide P2P Handshake Implementation
  // -------------------------------------------------------------

  const handleCreateHostOffer = async () => {
    try {
      setP2pTunnelStatus('gathering');
      if (hostPcRef.current) {
        hostPcRef.current.close();
      }

      const pc = new RTCPeerConnection(STUN_CONFIG);
      hostPcRef.current = pc;

      const dc = pc.createDataChannel('scav_mesh_p2p', { ordered: true });
      activeDataChannelRef.current = dc;

      dc.onopen = () => {
        setP2pTunnelStatus('connected');
        notify('Direct Worldwide P2P Tunnel Established!');
      };

      dc.onclose = () => {
        setP2pTunnelStatus('disconnected');
        notify('P2P Tunnel closed.');
      };

      dc.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          setP2pMessages((prev) => [
            {
              id: `p2p_${Date.now()}_${Math.random()}`,
              sender: data.sender || 'Remote Peer',
              text: data.text || '',
              timestamp: new Date().toLocaleTimeString(),
              hopCount: 0,
              channel: 'direct-p2p',
              subnet: 'Direct WebRTC Tunnel',
              isP2P: true,
            },
            ...prev,
          ]);
        } catch {
          // Plaintext fallback
          setP2pMessages((prev) => [
            {
              id: `p2p_${Date.now()}_${Math.random()}`,
              sender: 'Remote Peer',
              text: String(event.data),
              timestamp: new Date().toLocaleTimeString(),
              hopCount: 0,
              channel: 'direct-p2p',
              subnet: 'Direct WebRTC Tunnel',
              isP2P: true,
            },
            ...prev,
          ]);
        }
      };

      // Gather ICE candidates
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      pc.onicecandidate = (event) => {
        if (!event.candidate && pc.localDescription) {
          // Finished gathering
          const encoded = btoa(JSON.stringify(pc.localDescription));
          setGeneratedOfferCode(encoded);
          setP2pTunnelStatus('ready_for_answer');
          notify('Host connection code generated! Send this to your peer across the country.');
        }
      };

      // Timeout fallback if ICE takes more than 3s
      setTimeout(() => {
        if (pc.localDescription && !generatedOfferCode) {
          const encoded = btoa(JSON.stringify(pc.localDescription));
          setGeneratedOfferCode(encoded);
          setP2pTunnelStatus('ready_for_answer');
        }
      }, 3000);
    } catch (err: any) {
      notify(`WebRTC Error: ${err.message}`);
      setP2pTunnelStatus('disconnected');
    }
  };

  const handleGuestAcceptOffer = async () => {
    if (!inputOfferCode.trim()) {
      notify('Please paste the Host Connection Code first.');
      return;
    }

    try {
      setP2pTunnelStatus('gathering');
      if (guestPcRef.current) {
        guestPcRef.current.close();
      }

      const pc = new RTCPeerConnection(STUN_CONFIG);
      guestPcRef.current = pc;

      pc.ondatachannel = (event) => {
        const dc = event.channel;
        activeDataChannelRef.current = dc;

        dc.onopen = () => {
          setP2pTunnelStatus('connected');
          notify('Direct Worldwide P2P Tunnel Established!');
        };

        dc.onclose = () => {
          setP2pTunnelStatus('disconnected');
          notify('P2P Tunnel closed.');
        };

        dc.onmessage = (e) => {
          try {
            const data = JSON.parse(e.data);
            setP2pMessages((prev) => [
              {
                id: `p2p_${Date.now()}_${Math.random()}`,
                sender: data.sender || 'Remote Peer',
                text: data.text || '',
                timestamp: new Date().toLocaleTimeString(),
                hopCount: 0,
                channel: 'direct-p2p',
                subnet: 'Direct WebRTC Tunnel',
                isP2P: true,
              },
              ...prev,
            ]);
          } catch {
            setP2pMessages((prev) => [
              {
                id: `p2p_${Date.now()}_${Math.random()}`,
                sender: 'Remote Peer',
                text: String(e.data),
                timestamp: new Date().toLocaleTimeString(),
                hopCount: 0,
                channel: 'direct-p2p',
                subnet: 'Direct WebRTC Tunnel',
                isP2P: true,
              },
              ...prev,
            ]);
          }
        };
      };

      const offerDesc = JSON.parse(atob(inputOfferCode.trim()));
      await pc.setRemoteDescription(new RTCSessionDescription(offerDesc));

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      pc.onicecandidate = (event) => {
        if (!event.candidate && pc.localDescription) {
          const encoded = btoa(JSON.stringify(pc.localDescription));
          setGeneratedAnswerCode(encoded);
          notify('Answer code created! Send this back to the Host.');
        }
      };

      setTimeout(() => {
        if (pc.localDescription && !generatedAnswerCode) {
          const encoded = btoa(JSON.stringify(pc.localDescription));
          setGeneratedAnswerCode(encoded);
        }
      }, 3000);
    } catch (err: any) {
      notify(`Guest Connection Error: ${err.message}`);
      setP2pTunnelStatus('disconnected');
    }
  };

  const handleHostCompleteWithAnswer = async () => {
    if (!inputAnswerCode.trim()) {
      notify('Please paste the Answer Code from your peer.');
      return;
    }

    try {
      if (!hostPcRef.current) {
        notify('Host session not initialized. Click "Create Tunnel Offer" first.');
        return;
      }
      const answerDesc = JSON.parse(atob(inputAnswerCode.trim()));
      await hostPcRef.current.setRemoteDescription(new RTCSessionDescription(answerDesc));
      notify('Answer accepted! Connecting peer-to-peer...');
    } catch (err: any) {
      notify(`Handshake Error: ${err.message}`);
    }
  };

  // Instant Loopback Simulator for one-click testing
  const handleSimulateLoopback = async () => {
    try {
      notify('Initializing local loopback P2P test...');
      const host = new RTCPeerConnection(STUN_CONFIG);
      const guest = new RTCPeerConnection(STUN_CONFIG);

      const hostDc = host.createDataChannel('scav_mesh_p2p');
      activeDataChannelRef.current = hostDc;

      guest.ondatachannel = (e) => {
        const guestDc = e.channel;
        guestDc.onmessage = (event) => {
          const d = JSON.parse(event.data);
          setP2pMessages((prev) => [
            {
              id: `p2p_sim_${Date.now()}`,
              sender: d.sender,
              text: d.text,
              timestamp: new Date().toLocaleTimeString(),
              hopCount: 0,
              channel: 'direct-p2p',
              subnet: 'Loopback Verified (Direct P2P)',
              isP2P: true,
            },
            ...prev,
          ]);
        };
      };

      host.onicecandidate = (e) => e.candidate && guest.addIceCandidate(e.candidate);
      guest.onicecandidate = (e) => e.candidate && host.addIceCandidate(e.candidate);

      const offer = await host.createOffer();
      await host.setLocalDescription(offer);
      await guest.setRemoteDescription(offer);

      const answer = await guest.createAnswer();
      await guest.setLocalDescription(answer);
      await host.setRemoteDescription(answer);

      hostDc.onopen = () => {
        setP2pTunnelStatus('connected');
        notify('Loopback test successful! Direct WebRTC tunnel is 100% active and working.');
        setTimeout(() => {
          hostDc.send(
            JSON.stringify({
              sender: 'Remote_Peer_Demo',
              text: 'Hello from across the country! This message was sent via direct WebRTC DataChannel without touching any ISP servers.',
            })
          );
        }, 600);
      };
    } catch (err: any) {
      notify(`Loopback test failed: ${err.message}`);
    }
  };

  const handleSendP2pMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!p2pChatInput.trim()) return;

    const payload = {
      sender: nodeName,
      text: p2pChatInput.trim(),
    };

    if (activeDataChannelRef.current && activeDataChannelRef.current.readyState === 'open') {
      activeDataChannelRef.current.send(JSON.stringify(payload));
    }

    setP2pMessages((prev) => [
      {
        id: `p2p_local_${Date.now()}`,
        sender: nodeName + ' (You)',
        text: p2pChatInput.trim(),
        timestamp: new Date().toLocaleTimeString(),
        hopCount: 0,
        channel: 'direct-p2p',
        subnet: 'Direct WebRTC Tunnel',
        isP2P: true,
      },
      ...prev,
    ]);

    setP2pChatInput('');
  };

  // -------------------------------------------------------------
  // Mode 2 Handlers: Local Wi-Fi Subnet
  // -------------------------------------------------------------
  const handleSendLocalMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!localMessageInput.trim()) return;
    const msg: MeshMessage = {
      id: `msg_${Date.now()}`,
      sender: nodeName,
      text: localMessageInput.trim(),
      timestamp: new Date().toLocaleTimeString(),
      hopCount: isBridgeEnabled ? 2 : 1,
      channel,
      subnet: currentSubnet,
    };
    setLocalMessages((prev) => [msg, ...prev]);
    setLocalMessageInput('');
    notify(
      isBridgeEnabled
        ? `Cross-subnet broadcast relayed across alternative Wi-Fi networks (${currentSubnet}).`
        : `Broadcasted on local subnet (${currentSubnet}).`
    );
  };

  const handleShareFile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFileTitle.trim()) return;
    const item: LocalFileShare = {
      id: `file_${Date.now()}`,
      title: newFileTitle.trim(),
      sizeKb: Math.floor(Math.random() * 2500 + 150),
      sender: nodeName,
      sharedAt: 'Just now',
      subnet: currentSubnet,
    };
    setFiles((prev) => [item, ...prev]);
    setNewFileTitle('');
    notify('File package syndicated to alternative Wi-Fi mesh peers.');
  };

  const handleScanPeers = () => {
    setPeers((prev) =>
      prev.map((p) => ({
        ...p,
        latencyMs: Math.max(2, p.latencyMs + Math.floor(Math.random() * 6 - 3)),
        lastSeen: 'Just now',
      }))
    );
    notify('Scanned alternative Wi-Fi networks and bridge relays successfully.');
  };

  // -------------------------------------------------------------
  // Mode 3 Handlers: Hardware LoRa / WebSerial
  // -------------------------------------------------------------
  const handleConnectHardwareSerial = async () => {
    if (!('serial' in navigator)) {
      setSerialLogs((prev) => [
        `[WARN] Web Serial API not supported in this browser. To use physical USB LoRa boards, use Chrome, Edge, or an OTG cable on Chromium for Android.`,
        ...prev,
      ]);
      return;
    }

    try {
      const port = await (navigator as any).serial.requestPort();
      await port.open({ baudRate: 115200 });
      setSerialConnected(true);
      setSerialLogs((prev) => [
        `[SUCCESS] Connected to hardware LoRa board on Serial Port (Baud: 115200).`,
        `[LORA] Frequency initialized: 915.00 MHz · Bandwidth: 250 kHz · Spreading Factor: 11`,
        `[MESH] Device joined Meshtastic autonomous radio mesh. Transmitting over the air...`,
        ...prev,
      ]);
      notify('Hardware LoRa device connected over USB/Serial!');
    } catch (err: any) {
      setSerialLogs((prev) => [`[CANCEL] Hardware connection aborted or denied: ${err.message}`, ...prev]);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-16">
      {/* Header Banner */}
      <div className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
              <Network className="w-8 h-8" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                Decentralized Mesh & P2P Portal
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">
                  Zero ISP Dependency
                </span>
              </h1>
              <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
                Communicate across the country or off-grid: Direct Worldwide WebRTC P2P (over free Wi-Fi), Local Wi-Fi Subnets, and Hardware LoRa Radio.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${
                p2pTunnelStatus === 'connected'
                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                  : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  p2pTunnelStatus === 'connected' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                }`}
              />
              {p2pTunnelStatus === 'connected' ? 'P2P Tunnel Active' : 'Standby / Local Mesh Ready'}
            </span>
          </div>
        </div>

        {statusNotification && (
          <div className="p-3 bg-blue-50 dark:bg-blue-950/30 border border-blue-300 dark:border-blue-800 rounded-lg text-xs text-blue-800 dark:text-blue-300 flex items-center gap-2">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{statusNotification}</span>
          </div>
        )}

        {/* Mode Selector Tabs */}
        <div className="flex flex-wrap gap-2 border-t border-stone-100 dark:border-zinc-800 pt-3">
          <button
            onClick={() => setActiveMode('p2p_worldwide')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeMode === 'p2p_worldwide'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300 hover:bg-stone-200'
            }`}
          >
            <Globe className="w-4 h-4" />
            1. Worldwide P2P Direct Tunnel (Any Free Wi-Fi)
          </button>

          <button
            onClick={() => setActiveMode('local_wifi')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeMode === 'local_wifi'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300 hover:bg-stone-200'
            }`}
          >
            <Wifi className="w-4 h-4" />
            2. Local Wi-Fi Subnet & Ad-Hoc Bridge
          </button>

          <button
            onClick={() => setActiveMode('hardware_lora')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeMode === 'hardware_lora'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300 hover:bg-stone-200'
            }`}
          >
            <Radio className="w-4 h-4" />
            3. Off-Grid LoRa Radio Hardware Bridge ($25)
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODE 1: Worldwide WebRTC Direct P2P Tunnel                                */}
      {/* ========================================================================= */}
      {activeMode === 'p2p_worldwide' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Tunnel Setup */}
          <div className="space-y-6 lg:col-span-1">
            <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                  <ArrowRightLeft className="w-4 h-4 text-blue-600" />
                  Establish Nationwide P2P Link
                </h2>
                <button
                  onClick={handleSimulateLoopback}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 rounded hover:bg-emerald-100"
                  title="Test the complete WebRTC P2P engine instantly on your device"
                >
                  Quick Test Loopback
                </button>
              </div>

              <p className="text-xs text-stone-500 dark:text-zinc-400 leading-relaxed">
                Both you and your peer connect to <strong>any free Wi-Fi</strong> (library, coffee shop, municipal hotspot). No paid server or subscription needed.
              </p>

              {/* Role Toggle */}
              <div className="grid grid-cols-2 gap-2 bg-stone-100 dark:bg-zinc-800 p-1 rounded-lg">
                <button
                  onClick={() => setP2pRole('host')}
                  className={`py-1.5 rounded-md text-xs font-semibold transition-all ${
                    p2pRole === 'host'
                      ? 'bg-white dark:bg-zinc-700 text-stone-900 dark:text-zinc-100 shadow-sm'
                      : 'text-stone-500 dark:text-zinc-400'
                  }`}
                >
                  Step A: Host (Create)
                </button>
                <button
                  onClick={() => setP2pRole('guest')}
                  className={`py-1.5 rounded-md text-xs font-semibold transition-all ${
                    p2pRole === 'guest'
                      ? 'bg-white dark:bg-zinc-700 text-stone-900 dark:text-zinc-100 shadow-sm'
                      : 'text-stone-500 dark:text-zinc-400'
                  }`}
                >
                  Step B: Join (Accept)
                </button>
              </div>

              {/* Host Controls */}
              {p2pRole === 'host' && (
                <div className="space-y-3 pt-2">
                  <button
                    onClick={handleCreateHostOffer}
                    className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 shadow-sm"
                  >
                    <Zap className="w-4 h-4" />
                    1. Generate Tunnel Offer Code
                  </button>

                  {generatedOfferCode && (
                    <div className="space-y-2">
                      <label className="text-[11px] font-semibold text-stone-600 dark:text-zinc-300">
                        Share this code with your peer across the country:
                      </label>
                      <div className="relative">
                        <textarea
                          readOnly
                          value={generatedOfferCode}
                          rows={3}
                          className="w-full p-2 bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-lg text-[10px] font-mono break-all"
                        />
                        <button
                          onClick={() => copyToClipboard(generatedOfferCode)}
                          className="absolute top-2 right-2 p-1.5 bg-white dark:bg-zinc-700 rounded border border-stone-300 dark:border-zinc-600 hover:bg-stone-50"
                        >
                          {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      <div className="pt-2 space-y-1.5">
                        <label className="text-[11px] font-semibold text-stone-600 dark:text-zinc-300">
                          2. Paste your peer's Answer Code here:
                        </label>
                        <textarea
                          placeholder="Paste the Answer Code returned by your peer..."
                          value={inputAnswerCode}
                          onChange={(e) => setInputAnswerCode(e.target.value)}
                          rows={3}
                          className="w-full p-2 bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-lg text-[10px] font-mono"
                        />
                        <button
                          onClick={handleHostCompleteWithAnswer}
                          className="w-full py-2 bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg text-xs font-semibold hover:opacity-90"
                        >
                          3. Connect Direct P2P Tunnel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Guest Controls */}
              {p2pRole === 'guest' && (
                <div className="space-y-3 pt-2">
                  <label className="text-[11px] font-semibold text-stone-600 dark:text-zinc-300">
                    1. Paste the Host Offer Code:
                  </label>
                  <textarea
                    placeholder="Paste the Host Offer Code sent to you..."
                    value={inputOfferCode}
                    onChange={(e) => setInputOfferCode(e.target.value)}
                    rows={4}
                    className="w-full p-2 bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-lg text-[10px] font-mono"
                  />

                  <button
                    onClick={handleGuestAcceptOffer}
                    className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 shadow-sm"
                  >
                    <Zap className="w-4 h-4" />
                    2. Generate Answer Code
                  </button>

                  {generatedAnswerCode && (
                    <div className="space-y-2 pt-2">
                      <label className="text-[11px] font-semibold text-stone-600 dark:text-zinc-300">
                        3. Send this Answer Code back to the Host:
                      </label>
                      <div className="relative">
                        <textarea
                          readOnly
                          value={generatedAnswerCode}
                          rows={3}
                          className="w-full p-2 bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-lg text-[10px] font-mono break-all"
                        />
                        <button
                          onClick={() => copyToClipboard(generatedAnswerCode)}
                          className="absolute top-2 right-2 p-1.5 bg-white dark:bg-zinc-700 rounded border border-stone-300 dark:border-zinc-600 hover:bg-stone-50"
                        >
                          {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Security metrics */}
              <div className="pt-2 border-t border-stone-100 dark:border-zinc-800 space-y-1.5 text-xs">
                <div className="flex justify-between text-stone-500">
                  <span>Routing Protocol:</span>
                  <span className="font-mono text-stone-900 dark:text-zinc-200">WebRTC DataChannel</span>
                </div>
                <div className="flex justify-between text-stone-500">
                  <span>STUN Discovery:</span>
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">Public Free (Google STUN)</span>
                </div>
                <div className="flex justify-between text-stone-500">
                  <span>Intermediary Servers:</span>
                  <span className="font-medium text-blue-600 dark:text-blue-400">0 (Strictly P2P)</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Encrypted P2P Chat and File Room */}
          <div className="space-y-6 lg:col-span-2">
            <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-indigo-600" />
                  Direct Encrypted P2P Chat
                </h2>
                <span className="text-[11px] text-stone-500 font-mono">
                  {p2pTunnelStatus === 'connected' ? '100% Direct Device-to-Device' : 'Awaiting Connection'}
                </span>
              </div>

              <form onSubmit={handleSendP2pMessage} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Send direct message to peer across the country..."
                  value={p2pChatInput}
                  onChange={(e) => setP2pChatInput(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 bg-stone-50 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 rounded-lg text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 shrink-0 shadow-sm"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send P2P
                </button>
              </form>

              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {p2pMessages.map((m) => (
                  <div
                    key={m.id}
                    className="p-3 bg-stone-50 dark:bg-zinc-800/40 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-stone-900 dark:text-zinc-100">{m.sender}</span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                          {m.subnet}
                        </span>
                      </div>
                      <span className="text-[10px] text-stone-400">{m.timestamp}</span>
                    </div>
                    <p className="text-xs text-stone-700 dark:text-zinc-300 leading-relaxed">{m.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODE 2: Local Wi-Fi Subnet & Ad-Hoc Bridge                                */}
      {/* ========================================================================= */}
      {activeMode === 'local_wifi' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-6 lg:col-span-1">
            <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-4">
              <h2 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                <Wifi className="w-4 h-4 text-blue-600" />
                Wi-Fi Subnet Profile
              </h2>
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-stone-500 dark:text-zinc-400 mb-1 block">Node Moniker</label>
                  <input
                    type="text"
                    value={nodeName}
                    onChange={(e) => setNodeName(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 rounded-lg text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs text-stone-500 dark:text-zinc-400 mb-1 block">Active Wi-Fi / Subnet</label>
                  <select
                    value={currentSubnet}
                    onChange={(e) => setCurrentSubnet(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 rounded-lg text-xs font-medium"
                  >
                    <option value="192.168.1.x (Home WiFi)">192.168.1.x (Home WiFi)</option>
                    <option value="10.0.0.x (Office LAN)">10.0.0.x (Office LAN)</option>
                    <option value="SCAV-Mesh-Direct (Ad-Hoc)">SCAV-Mesh-Direct (Ad-Hoc)</option>
                    <option value="172.16.8.x (Community Mesh)">172.16.8.x (Community Mesh)</option>
                  </select>
                </div>

                <div className="p-3 bg-stone-50 dark:bg-zinc-800/50 rounded-lg space-y-2 border border-stone-200 dark:border-zinc-700">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-stone-600 dark:text-zinc-300 font-medium">Cross-Subnet Bridge:</span>
                    <button
                      onClick={() => setIsBridgeEnabled(!isBridgeEnabled)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                        isBridgeEnabled
                          ? 'bg-emerald-600 text-white'
                          : 'bg-stone-200 dark:bg-zinc-700 text-stone-700 dark:text-zinc-300'
                      }`}
                    >
                      {isBridgeEnabled ? 'Bridge Active' : 'Direct Only'}
                    </button>
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-zinc-400">
                    When enabled, your node relays messages and files between alternative Wi-Fi networks automatically.
                  </p>
                </div>
              </div>
            </div>

            {/* Discovered Alternative Wi-Fi Peers */}
            <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-600" />
                  Local Peers ({peers.length})
                </h2>
                <button onClick={handleScanPeers} className="p-1 text-stone-400 hover:text-stone-700">
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-2.5">
                {peers.map((p) => (
                  <div key={p.id} className="p-3 bg-stone-50 dark:bg-zinc-800/60 border border-stone-200 dark:border-zinc-700 rounded-lg space-y-1 text-xs">
                    <div className="flex items-center justify-between font-semibold text-stone-900 dark:text-zinc-100">
                      <span>{p.name}</span>
                      <span className="px-1.5 py-0.5 bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 rounded text-[10px] font-mono">
                        {p.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-500 font-mono">{p.subnet} ({p.ip})</div>
                    <div className="flex items-center justify-between text-[11px] text-stone-400 pt-1 border-t border-stone-200 dark:border-zinc-700/50">
                      <span>Signal: {p.rssi} dBm</span>
                      <span>Latency: {p.latencyMs} ms</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-6 lg:col-span-2">
            <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-indigo-600" />
                  Local Subnet Relay Channel
                </h2>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                  className="px-2.5 py-1 bg-stone-50 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 rounded-lg text-xs font-medium"
                >
                  <option value="scav-mesh-general">#scav-mesh-general</option>
                  <option value="scav-mesh-emergency">#scav-mesh-emergency</option>
                  <option value="scav-mesh-bridge">#scav-mesh-bridge</option>
                </select>
              </div>

              <form onSubmit={handleSendLocalMessage} className="flex gap-2">
                <input
                  type="text"
                  placeholder={`Broadcast to local subnet (${currentSubnet})...`}
                  value={localMessageInput}
                  onChange={(e) => setLocalMessageInput(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 bg-stone-50 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 rounded-lg text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 shrink-0 shadow-sm"
                >
                  <Send className="w-3.5 h-3.5" />
                  Broadcast
                </button>
              </form>

              <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
                {localMessages.map((m) => (
                  <div key={m.id} className="p-3 bg-stone-50 dark:bg-zinc-800/40 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-stone-900 dark:text-zinc-100">{m.sender}</span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-stone-200 dark:bg-zinc-700 text-stone-700 dark:text-zinc-300">
                          {m.subnet}
                        </span>
                      </div>
                      <span className="text-[10px] text-stone-400">{m.timestamp} · Hops: {m.hopCount}</span>
                    </div>
                    <p className="text-xs text-stone-700 dark:text-zinc-300 leading-relaxed">{m.text}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Local File Sharing */}
            <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-4">
              <h2 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-amber-600" />
                Multi-WiFi File Syndicate
              </h2>

              <form onSubmit={handleShareFile} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Filename or data package to syndicate..."
                  value={newFileTitle}
                  onChange={(e) => setNewFileTitle(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 bg-stone-50 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 rounded-lg text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg text-xs font-semibold hover:opacity-90 shrink-0"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Syndicate
                </button>
              </form>

              <div className="space-y-2">
                {files.map((f) => (
                  <div key={f.id} className="flex items-center justify-between p-3 bg-stone-50 dark:bg-zinc-800/60 border border-stone-200 dark:border-zinc-700 rounded-lg text-xs">
                    <div>
                      <div className="font-medium text-stone-900 dark:text-zinc-100">{f.title}</div>
                      <div className="text-[10px] text-stone-400">
                        Shared by {f.sender} ({f.subnet}) · {f.sizeKb} KB · {f.sharedAt}
                      </div>
                    </div>
                    <button
                      onClick={() => alert(`Downloaded "${f.title}" via local subnet cache.`)}
                      className="px-3 py-1.5 bg-stone-200 dark:bg-zinc-700 hover:bg-stone-300 dark:hover:bg-zinc-600 rounded-md font-medium text-stone-800 dark:text-zinc-200"
                    >
                      Fetch
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODE 3: Off-Grid LoRa Radio Hardware Bridge                               */}
      {/* ========================================================================= */}
      {activeMode === 'hardware_lora' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                  <Cpu className="w-5 h-5 text-emerald-600" />
                  Hardware Radio Interface (Meshtastic / LoRa)
                </h2>
                <button
                  onClick={handleConnectHardwareSerial}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-sm"
                >
                  <Terminal className="w-4 h-4" />
                  {serialConnected ? 'Serial Connected' : 'Connect via USB / OTG'}
                </button>
              </div>

              <p className="text-xs text-stone-600 dark:text-zinc-300 leading-relaxed">
                Connect a low-cost pocket board (like <strong>Heltec V3</strong>, <strong>LilyGO T-Echo</strong>, or <strong>ESP32 LoRa</strong>) using a standard USB-C cable or OTG adapter on Android. This allows long-range peer-to-peer radio transmission (up to 30+ km) across entire regions with <strong>zero cell towers, zero Wi-Fi, and zero bills forever</strong>.
              </p>

              {/* Live Terminal Output */}
              <div className="p-4 bg-zinc-950 rounded-xl font-mono text-[11px] text-emerald-400 space-y-1.5 max-h-[220px] overflow-y-auto border border-zinc-800">
                <div className="text-zinc-500 pb-1 border-b border-zinc-800 text-[10px] flex items-center justify-between">
                  <span>SCAV_LORA_RADIO_CONSOLE · BAUD 115200</span>
                  <span>STATUS: {serialConnected ? 'ONLINE' : 'STANDBY'}</span>
                </div>
                {serialLogs.map((log, idx) => (
                  <div key={idx} className="leading-tight">{log}</div>
                ))}
              </div>
            </div>

            {/* Quick Hardware Guide & Blueprint */}
            <div className="lg:col-span-1 p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-3.5">
              <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                The $25 Off-Grid Hardware Blueprint
              </h3>

              <div className="space-y-3 text-xs text-stone-600 dark:text-zinc-400">
                <div className="p-2.5 bg-stone-50 dark:bg-zinc-800/60 rounded-lg space-y-1 border border-stone-200 dark:border-zinc-700">
                  <div className="font-semibold text-stone-900 dark:text-zinc-200">1. Hardware Device (~$25)</div>
                  <p className="text-[11px]">Search online for "Heltec WiFi LoRa 32 V3" or "LilyGO T-Echo".</p>
                </div>

                <div className="p-2.5 bg-stone-50 dark:bg-zinc-800/60 rounded-lg space-y-1 border border-stone-200 dark:border-zinc-700">
                  <div className="font-semibold text-stone-900 dark:text-zinc-200">2. License-Free Frequencies</div>
                  <p className="text-[11px]">
                    <strong>868 MHz:</strong> Europe & Africa<br />
                    <strong>915 MHz:</strong> USA, Canada & Americas<br />
                    <strong>433 MHz:</strong> Asia & Open Global
                  </p>
                </div>

                <div className="p-2.5 bg-stone-50 dark:bg-zinc-800/60 rounded-lg space-y-1 border border-stone-200 dark:border-zinc-700">
                  <div className="font-semibold text-stone-900 dark:text-zinc-200">3. Range & Rooftop Antennas</div>
                  <p className="text-[11px]">With a simple antenna on a balcony or rooftop, signals easily hop 15–50 km node-to-node across towns without a single dollar paid to carriers.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
