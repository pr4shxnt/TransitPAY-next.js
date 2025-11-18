#include <SoftwareSerial.h>
#include <TinyGPS++.h>

// ESP8266 TX Pin connected to NEO-6M RX Pin
static const int RXPin = D5; // D5 (GPIO14) on the ESP8266 (Used as SoftwareSerial RX)
// ESP8266 RX Pin connected to NEO-6M TX Pin
static const int TXPin = D6; // D6 (GPIO12) on the ESP8266 (Used as SoftwareSerial TX)
static const uint32_t GPSBaud = 9600;

// The TinyGPS++ object
TinyGPSPlus gps;

// The SoftwareSerial object
// Arguments are (RX pin, TX pin, inverse_logic)
SoftwareSerial ss(RXPin, TXPin);

void setup() {
  Serial.begin(115200);
  Serial.println(F("ESP8266 NEO-6M GPS Test"));

  // Start the SoftwareSerial port for the GPS module
  ss.begin(GPSBaud);
  Serial.println(F("GPS Serial started at 9600 baud."));
}

void loop() {
  // Check if there is data coming from the GPS module
  while (ss.available() > 0) {
    // Pass the incoming data to the TinyGPS++ object
    if (gps.encode(ss.read())) {
      // If a complete GPRMC or GGA sentence has been processed, display the data
      displayInfo();
    }
  }

  // If the TinyGPS++ object hasn't received any data for a while, 
  // check for a potential connection issue or timeout.
  if (millis() > 5000 && gps.charsProcessed() < 10) {
    Serial.println(F("No GPS data received: check wiring or module power."));
    while(true); // Stop loop execution
  }
}

void displayInfo() {
  Serial.print(F("Location: "));
  if (gps.location.isValid()) {
    Serial.print(gps.location.lat(), 6); // Latitude with 6 decimal places
    Serial.print(F(","));
    Serial.print(gps.location.lng(), 6); // Longitude with 6 decimal places
  } else {
    Serial.print(F("INVALID"));
  }

  Serial.print(F(" | Sats: "));
  Serial.print(gps.satellites.value());

  Serial.print(F(" | Alt: "));
  Serial.print(gps.altitude.meters());
  Serial.print(F("m"));

  Serial.print(F(" | Speed: "));
  Serial.print(gps.speed.kmph());
  Serial.print(F("km/h"));
  
  // Add other data if needed: date, time, HDOP, etc.

  Serial.println();
}