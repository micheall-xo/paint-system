# Mobile App

React Native mobile application for the Paint Manufacturing Management System,.

## Features

- NFC tag scanning
- Camera integration
- Location tracking
- Worker task management
- Production batch recording

## Setup

```bash
cd mobile-app
npm install
```

## Development

```bash
npm start
```

Scan the QR code with Expo Go app on your device.

## Build

### Android
```bash
npm run android
# or
eas build --platform android
```

### iOS
```bash
npm run ios
# or
eas build --platform ios
```

## Environment Variables

Create `.env` file:

```
EXPO_PUBLIC_API_URL=http://localhost:3000/api/v1
```

## Permissions

The app requires:
- Camera (for NFC tag visual verification)
- NFC (for tag scanning)
- Location (for inventory tracking)

## Project Structure

```
src/
├── screens/        # Screen components
│   └── worker/     # Worker-specific screens
├── services/       # API and NFC services
├── components/     # Reusable components
└── navigation/     # Navigation setup
```

## NFC Scanning

The app uses `react-native-nfc-manager` for NFC tag scanning. Ensure your device supports NFC.

## Testing

Test on physical device with NFC support. NFC does not work in simulators/emulators.
