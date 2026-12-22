import { Linking, Platform } from 'react-native';
import { appAlert } from './dialog';
import { cleanPhone, formatNavAddress } from './utils';

function destinationOf(point) {
  const address = formatNavAddress(point);
  if (point.street || point.city) return address;
  if (point.lat != null && point.lng != null) return `${point.lat},${point.lng}`;
  return address;
}

export async function openNavigation(point) {
  const encodedAddress = encodeURIComponent(destinationOf(point));
  const universalUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodedAddress}&travelmode=driving&dir_action=navigate`;

  if (Platform.OS === 'android') {
    const nativeUrl = `google.navigation:q=${encodedAddress}&mode=d`;
    try {
      const supported = await Linking.canOpenURL(nativeUrl);
      if (supported) {
        await Linking.openURL(nativeUrl);
        return;
      }
      await Linking.openURL(nativeUrl);
      return;
    } catch (e) {
    }
  }

  try {
    await Linking.openURL(universalUrl);
  } catch (e) {
    appAlert('Nawigacja', 'Nie udało się otworzyć Google Maps na tym urządzeniu.');
  }
}

export async function callPhone(phone) {
  const number = cleanPhone(phone);
  if (!number) {
    appAlert('Telefon', 'Brak numeru telefonu dla tego punktu.');
    return;
  }
  try {
    await Linking.openURL(`tel:${number}`);
  } catch (e) {
    appAlert('Telefon', `Nie udało się wybrać numeru ${number}.`);
  }
}
