# Network Troubleshooter

A React Native mobile app that helps non-technical users diagnose and troubleshoot internet connection issues. Built with Expo, TypeScript, and Supabase.

## Features

- **Simple UI** - Designed for non-technical users with a confidence-building interface
- **Background collection** - Gathers network metrics immediately on app open
- **Cloud sync** - Stores results in Supabase with user accounts
- **Google OAuth** - One-click sign-in
- **GPS location** - Maps network issues by area
- **Failover reporting** - Reports WiFi issues via cellular when WiFi is down

## Diagnostic Tests

### Quick Check (on app open)
- Connection type detection (WiFi/Cellular/None)
- Basic internet reachability check

### Full Diagnostic Suite
1. **Latency Tests** - Measures response time to gateway, DNS, and internet
2. **DNS Resolution** - Times how long it takes to resolve domains
3. **Packet Loss & Jitter** - Multiple samples for consistency measurement
4. **Speed Test** - Download/upload via Cloudflare endpoints

### Smart Analysis
- Calculates a 0-100 quality score
- Detects issues and provides plain-language explanations
- Generates actionable recommendations

## Setup

### Prerequisites
- Node.js 18+
- npm or yarn
- Expo CLI (`npm install -g expo-cli`)
- A Supabase project

### 1. Clone and Install

```bash
cd NetworkTroubleshooter
npm install
```

### 2. Configure Supabase

1. Create a new project at [supabase.com](https://supabase.com)
2. Run the SQL schema in `supabase/schema.sql` in your Supabase SQL Editor
3. Enable Google OAuth in Authentication > Providers > Google
4. Copy your project URL and anon key from Settings > API

### 3. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` with your Supabase credentials:
```
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
```

### 4. Configure OAuth Redirect

In your Supabase project:
1. Go to Authentication > URL Configuration
2. Add `networktroubleshooter://auth/callback` to Redirect URLs

### 5. Run the App

```bash
# Start Expo development server
npm start

# Run on iOS
npm run ios

# Run on Android
npm run android
```

## Project Structure

```
NetworkTroubleshooter/
├── app/                    # Expo Router screens
│   ├── (auth)/
│   │   └── login.tsx       # Login screen with Google OAuth
│   ├── (tabs)/
│   │   ├── index.tsx       # Home/Dashboard
│   │   ├── test.tsx        # Run diagnostic
│   │   ├── history.tsx     # Past results
│   │   └── settings.tsx    # App settings
│   └── _layout.tsx         # Root layout
├── components/             # Reusable UI components
│   ├── HealthScore.tsx     # Score display
│   ├── DiagnosticCard.tsx  # Test results display
│   ├── RecommendationList.tsx
│   ├── TestProgress.tsx
│   └── OutageReportModal.tsx
├── services/
│   ├── networkTests.ts     # Ping, DNS, speed tests
│   ├── diagnostics.ts      # Analysis & scoring
│   ├── location.ts         # GPS handling
│   └── supabase.ts         # Database operations
├── hooks/
│   ├── useNetworkInfo.ts
│   ├── useBackgroundTests.ts
│   ├── useAuth.ts
│   └── useOutageReport.ts
├── lib/
│   ├── supabase.ts         # Supabase client setup
│   └── store.ts            # Zustand store
├── types/
│   └── index.ts            # TypeScript types
└── supabase/
    └── schema.sql          # Database schema
```

## Quality Score

The app calculates a connection health score from 0-100:

- 🟢 **80-100**: "Your connection is great!"
- 🟡 **50-79**: "Your connection has some issues"
- 🔴 **0-49**: "Your connection needs attention"

The score factors in:
- Latency (30% weight)
- Packet loss (25% weight)
- Download speed (20% weight)
- Upload speed (10% weight)
- Jitter (10% weight)
- DNS resolution time (5% weight)

## Database Schema

The app uses three main tables:

- **profiles** - User profiles (linked to Supabase Auth)
- **test_results** - Network diagnostic results with location
- **outage_reports** - User-submitted outage reports

PostGIS is used for geographic queries to find nearby outages and area statistics.

## Troubleshooting

### OAuth not working
- Ensure the redirect URL is correctly configured in Supabase
- Check that the app scheme in `app.json` matches your redirect URL

### Location not working
- Grant location permissions when prompted
- On iOS, you may need to rebuild the app after changing permissions

### Tests showing null results
- Ensure internet connectivity
- Some networks may block speed test endpoints

## License

MIT
