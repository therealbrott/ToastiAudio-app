<script module>
  const P = {
    play: 'M7 4l13 8-13 8z', pause: 'M6 4h4v16H6zM14 4h4v16h-4z', next: 'M16.5 5H19v14h-2.5zM5 5l10.5 7L5 19z', prev: 'M5 5h2.5v14H5zM19 5v14L8.5 12z',
    shuffle: 'M17 3l4 4-4 4V8h-2.2l-8 10H3v-2h2.9l8-10H17zM3 6h3.8l2.5 3.1L8 10.7 5.9 8H3zM17 13l4 4-4 4v-3h-3.100l-2.6-3.2 1.3-1.6 2.2 2.800H17z',
    repeat: 'M7 6h10V3l4 4-4 4V8H8v4H6V7zM17 18H7v3l-4-4 4-4v3h9v-4h2v5z', volume: 'M4 9h4l5-4v14l-5-4H4zM15.5 8.500a5 5 0 010 7M18 6a8.5 8.5 0 010 12', mute: 'M4 9h4l5-4v14l-5-4H4zM16 9.500l5 5M21 9.500l-5 5',
    lyrics: 'M4 5h16v2H4zM4 9.500h11v2H4zM4 14h16v2H4zM4 18.500h8v2H4z', panel: 'M3 5h18v14H3zM14 5v14', mini: 'M3 5h18v14H3zM12 12h7v5h-7z', heart: 'M12 20C5.500 15.500 3 12 3 8.700A4.700 4.700 0 0112 6.500a4.700 4.700 0 019 2.200c0 3.300-2.500 6.800-9 11.300z', liked: 'M12 21C5 16 2 12.300 2 8.700A5.700 5.700 0 0112 5a5.700 5.700 0 0110 3.700c0 3.600-3 7.300-10 12.300z', spark: 'M12 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3z', film: 'M3 6h12v12H3zM15 10l6-3v10l-6-3', grow: 'M4 10V4h6M20 14v6h-6M4 4l6.500 6.500M20 20l-6.500-6.500', styles: 'M4 4h16v7H4zM4 15h16v5H4z',
    songs: 'M9 4l11-2v13.500a3 3 0 11-2-2.800V6.500l-7 1.300V17.500a3 3 0 11-2-2.800z', album: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 9.500a2.5 2.5 0 110 5 2.5 2.5 0 010-5z', artist: 'M12 4a4 4 0 110 8 4 4 0 010-8zM4 20c0-4 3.5-6 8-6s8 2 8 6z',
    stream: 'M12 10.500a1.5 1.5 0 110 3 1.5 1.5 0 010-3zM8.5 15.500a5 5 0 010-7M15.5 8.500a5 5 0 010 7M5.5 18.500a9 9 0 010-13M18.5 5.500a9 9 0 010 13', list: 'M4 6h12v2H4zM4 11h12v2H4zM4 16h7v2H4zM15 14l6 3.5-6 3.500z',
    history: 'M4 12a8 8 0 108-8 8 8 0 00-6.500 3.300M4 4v4h4M12 8v4.500l3 2',
    settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5a2 2 0 100 4 2 2 0 000-4zM9 15a2 2 0 100 4 2 2 0 000-4z', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l4.5 4.5', back: 'M15 5l-7 7 7 7', more: 'M5 10.500h3v3H5zM10.5 10.500h3v3h-3zM16 10.500h3v3h-3z', folder: 'M3 5h7l2 2.500h9V19H3z',
  };
  const LINE = new Set(['heart', 'film', 'grow', 'styles', 'history', 'panel', 'mini', 'plus', 'x', 'search', 'back', 'settings', 'stream', 'volume', 'mute']);
</script>
<script>let { name, size = 20 } = $props();</script>
<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={LINE.has(name) ? 'none' : 'currentColor'} stroke={LINE.has(name) ? 'currentColor' : 'none'} stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill-rule="evenodd"><path d={P[name]} /></svg>
