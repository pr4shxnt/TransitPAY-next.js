#include <TinyGPS++.h>          // Tiny GPS Plus Library
#include <SoftwareSerial.h>     // Software Serial Library for GPS communication

// Ublox 6m GPS module to pins 12 (RX) and 13 (TX)
static const int RXPin = 12, TXPin = 13;
static const uint32_t GPSBaud = 9600;

float spd;                      // Variable to store the speed
float sats;                     // Variable to store no. of satellites response
String bearing;                 // Variable to store orientation or direction of GPS

TinyGPSPlus gps;                // Create an Instance of the TinyGPS++ object called gps
SoftwareSerial ss(RXPin, TXPin); // The serial connection to the GPS device

void setup()
{
  // Initialize USB Serial Monitor for debugging
  // Set to a standard rate, e.g., 115200, for faster debugging, 
  // but keeping it at 9600 as per your original sketch if you prefer.
  Serial.begin(9600);
  Serial.println(F("\n--- ESP8266 GPS Tracker (Cleaned) ---"));
  Serial.println(F("Listening for GPS data on GPIO12/13 at 9600 baud."));

  // Set Software Serial Comm Speed to 9600
  ss.begin(GPSBaud);
}

void checkGPS() {
  if (gps.charsProcessed() < 10) {
    Serial.println(F("--- ALERT: No GPS detected: check wiring/power. ---"));
  }
}

void loop()
{
  // Instead of a simple delay, we use smartDelay to process incoming GPS data
  // while we wait, preventing data loss and WDT crashes.
  smartDelay(1000);

  // Print all available information to the Serial Monitor
  displayGPSData();

  // Check if we haven't received any data after 5 seconds of total runtime
  if (millis() > 5000 && gps.charsProcessed() < 10) {
    checkGPS();
  }
}

// This custom version of delay() ensures that the gps object is being "fed"
// with incoming serial data, preventing WDT issues and data loss.
static void smartDelay(unsigned long ms)
{
  unsigned long start = millis();
  do
  {
    // Process all available incoming GPS data
    while (ss.available()) {
      gps.encode(ss.read());
    }
  } while (millis() - start < ms);
}


void displayGPSData()
{
  Serial.println(F("------------------------------------"));
  
  if (gps.location.isValid())
  {
    // Latitude and Longitude
    Serial.print(F("📍 LAT/LNG : "));
    Serial.print(gps.location.lat(), 6); // 6 decimal places for precision
    Serial.print(F(", "));
    Serial.println(gps.location.lng(), 6);

    // Satellites and HDOP
    Serial.print(F("🛰️ Sats/HDOP: "));
    Serial.print(gps.satellites.value());
    Serial.print(F(" | HDOP: "));
    Serial.println(gps.hdop.value() / 100.0, 2); // HDOP converted to float

    // Altitude
    Serial.print(F("⏫ Altitude : "));
    Serial.print(gps.altitude.feet());
    Serial.println(F(" ft"));

    // Speed and Course
    Serial.print(F("⏩ Speed    : "));
    Serial.print(gps.speed.kmph());
    Serial.print(F(" km/h | Heading: "));
    Serial.println(gps.course.deg());

    // UTC Date and Time
    Serial.print(F("⏱️ Time UTC : "));
    if (gps.time.isValid()) {
      Serial.print(gps.time.hour());
      Serial.print(":");
      Serial.print(gps.time.minute());
      Serial.print(":");
      Serial.println(gps.time.second());
    } else {
      Serial.println(F("INVALID TIME"));
    }
  }
  else
  {
    // When no fix is available
    Serial.print(F("🔴 Waiting for GPS Fix..."));
    Serial.print(F(" | Chars Processed: "));
    Serial.println(gps.charsProcessed());
  }

  Serial.println();
}