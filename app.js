/* WORKER SAFETY FIRST - APPLICATION LOGIC & HARDWARE SIMULATOR */
document.addEventListener("DOMContentLoaded", () => {
    // UI Elements - Phone App
    const statusTime = document.getElementById("statusTime");
    const bleIcon = document.getElementById("bleIcon");
    const bleStatusText = document.getElementById("bleStatusText");
    const bleDeviceInfo = document.getElementById("bleDeviceInfo");
    const btnConnectBle = document.getElementById("btnConnectBle");
 
    const statusCard = document.getElementById("statusCard");
    const statusEmoji = document.getElementById("statusEmoji");
    const statusTitle = document.getElementById("statusTitle");
    const statusDesc = document.getElementById("statusDesc");
 
    const lblLatitude = document.getElementById("lblLatitude");
    const lblLongitude = document.getElementById("lblLongitude");
    const gpsStatusText = document.getElementById("gpsStatusText");
    const btnViewLocation = document.getElementById("btnViewLocation");
 
    const lblSupervisorPhone = document.getElementById("lblSupervisorPhone");
    const btnCallSupervisor = document.getElementById("btnCallSupervisor");
 
    const emergencyOverlay = document.getElementById("emergencyOverlay");
    const alertCoordinates = document.getElementById("alertCoordinates");
    const btnSilenceAlert = document.getElementById("btnSilenceAlert");
    const btnDismissAlert = document.getElementById("btnDismissAlert");
 
    const dialerOverlay = document.getElementById("dialerOverlay");
    const dialerPhoneNumber = document.getElementById("dialerPhoneNumber");
    const dialerSource = document.getElementById("dialerSource");
    const btnHangUp = document.getElementById("btnHangUp");
 
    // UI Elements - Simulator Panel
    const simBtnConnect = document.getElementById("simBtnConnect");
    const simBtnDisconnect = document.getElementById("simBtnDisconnect");
    const simBtnSafe = document.getElementById("simBtnSafe");
    const simBtnFall = document.getElementById("simBtnFall");
    const simBtnShake = document.getElementById("simBtnShake");
 
    const simSupervisorPhone = document.getElementById("simSupervisorPhone");
    const simLatitude = document.getElementById("simLatitude");
    const simLongitude = document.getElementById("simLongitude");
    const simUseRealGps = document.getElementById("simUseRealGps");
 
    const hwMpuState = document.getElementById("hwMpuState");
    const hwServoState = document.getElementById("hwServoState");
    const hwBuzzerState = document.getElementById("hwBuzzerState");
 
    // App State Variables
    let isConnected = false;
    let isFallState = false;
 
    // FIX 1: Initialize supervisorNumber from the actual HTML input value,
    // not a hardcoded string — keeps the default in sync with what's shown in the UI.
    let supervisorNumber = simSupervisorPhone.value || "+1-555-0199";
 
    let latitude = 37.7749;
    let longitude = -122.4194;
    let isDialing = false;
    let lastShakeTime = 0;
 
    // Web Audio Variables for Alarm
    let audioCtx = null;
    let alarmOscillator = null;
    let alarmLfo = null;
    let alarmGain = null;
    let isAudioPlaying = false;
 
    // Bluetooth GATT Variables (For real BLE support)
    let bleDevice = null;
    let bleCharacteristic = null;
    const BLE_SERVICE_UUID = '0000ffe0-0000-1000-8000-00805f9b34fb';
    const BLE_CHARACTERISTIC_UUID = '0000ffe1-0000-1000-8000-00805f9b34fb';
 
    // Initialize Phone Clock
    function updateClock() {
        const now = new Date();
        let hours = now.getHours();
        let minutes = now.getMinutes();
        hours = hours < 10 ? "0" + hours : hours;
        minutes = minutes < 10 ? "0" + minutes : minutes;
        statusTime.textContent = `${hours}:${minutes}`;
    }
    updateClock();
    setInterval(updateClock, 1000);
 
    // Sync supervisor phone display with the already-initialized value on load
    lblSupervisorPhone.textContent = supervisorNumber;
    dialerPhoneNumber.textContent = supervisorNumber;
 
    // Update Supervisor Phone on Input Change
    simSupervisorPhone.addEventListener("input", (e) => {
        supervisorNumber = e.target.value || "+1-555-0199";
        lblSupervisorPhone.textContent = supervisorNumber;
        dialerPhoneNumber.textContent = supervisorNumber;
    });
 
    // ==========================================================================
    // ALARM SYSTEM (WEB AUDIO API SIREN)
    // ==========================================================================
    function initAudio() {
        if (!audioCtx) {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
    }
 
    function startAlarmSiren() {
        initAudio();
        if (isAudioPlaying) return;
 
        // Create Nodes
        alarmOscillator = audioCtx.createOscillator();
        alarmGain = audioCtx.createGain();
 
        // Setup dual tone modulation via LFO
        alarmLfo = audioCtx.createOscillator();
        const lfoGain = audioCtx.createGain();
 
        alarmOscillator.type = "sine";
        alarmOscillator.frequency.value = 880;
 
        alarmLfo.type = "sine";
        alarmLfo.frequency.value = 2.5;
        lfoGain.gain.value = 150;
 
        alarmGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
        alarmGain.gain.linearRampToValueAtTime(0.35, audioCtx.currentTime + 0.1);
 
        alarmLfo.connect(lfoGain);
        lfoGain.connect(alarmOscillator.frequency);
        alarmOscillator.connect(alarmGain);
        alarmGain.connect(audioCtx.destination);
 
        alarmOscillator.start();
        alarmLfo.start();
        isAudioPlaying = true;
 
        hwBuzzerState.textContent = "ACTIVE";
        hwBuzzerState.className = "hw-value state-red";
    }
 
    function stopAlarmSiren() {
        if (!isAudioPlaying) return;
 
        // FIX 2: Null out node references after stopping to prevent stale
        // references from being reused on the next alarm trigger.
        if (alarmOscillator) {
            try { alarmOscillator.stop(); alarmOscillator.disconnect(); } catch (e) { console.error(e); }
            alarmOscillator = null;
        }
        if (alarmLfo) {
            try { alarmLfo.stop(); alarmLfo.disconnect(); } catch (e) { console.error(e); }
            alarmLfo = null;
        }
        if (alarmGain) {
            try { alarmGain.disconnect(); } catch (e) { console.error(e); }
            alarmGain = null;
        }
 
        isAudioPlaying = false;
 
        hwBuzzerState.textContent = "OFF";
        hwBuzzerState.className = "hw-value text-muted";
    }
 
    function triggerVibrate() {
        if ("vibrate" in navigator) {
            navigator.vibrate([400, 200, 400, 200, 800, 200, 400]);
        }
    }
 
    // ==========================================================================
    // GPS LOCATION RETRIEVAL
    // ==========================================================================
    function updateCoordinates(lat, lng, sourceText) {
        latitude = parseFloat(lat);
        longitude = parseFloat(lng);
 
        lblLatitude.textContent = latitude.toFixed(6);
        lblLongitude.textContent = longitude.toFixed(6);
        alertCoordinates.textContent = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
        gpsStatusText.textContent = `Location: ${sourceText}`;
 
        // FIX 3 (part): Update the map URL and enable the button using classList
        // so we don't wipe the existing btn / btn-secondary classes.
        const mapUrl = `https://maps.google.com/?q=${latitude},${longitude}`;
        btnViewLocation.href = mapUrl;
        btnViewLocation.classList.remove("disabled"); // FIX 7
    }
 
    function getGPSLocation() {
        gpsStatusText.textContent = "Retrieving GPS coordinates...";
 
        if (!simUseRealGps.checked) {
            const mockLat = parseFloat(simLatitude.value) || 37.7749;
            const mockLng = parseFloat(simLongitude.value) || -122.4194;
            // FIX 3: Update alertCoordinates immediately with mock values so
            // the overlay never shows stale "Retrieving GPS..." text.
            alertCoordinates.textContent = `${parseFloat(mockLat).toFixed(5)}, ${parseFloat(mockLng).toFixed(5)}`;
            updateCoordinates(mockLat, mockLng, "Simulator Override");
            return;
        }
 
        if ("geolocation" in navigator) {
            const options = { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 };
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    updateCoordinates(
                        position.coords.latitude,
                        position.coords.longitude,
                        "GPS Sensor (High Accuracy)"
                    );
                },
                (error) => {
                    console.warn(`Geolocation failed: ${error.message}. Falling back to simulator values.`);
                    const mockLat = parseFloat(simLatitude.value) || 37.7749;
                    const mockLng = parseFloat(simLongitude.value) || -122.4194;
                    alertCoordinates.textContent = `${mockLat.toFixed(5)}, ${mockLng.toFixed(5)}`;
                    updateCoordinates(mockLat, mockLng, "GPS Mock Fallback");
                },
                options
            );
        } else {
            const mockLat = parseFloat(simLatitude.value) || 37.7749;
            const mockLng = parseFloat(simLongitude.value) || -122.4194;
            alertCoordinates.textContent = `${mockLat.toFixed(5)}, ${mockLng.toFixed(5)}`;
            updateCoordinates(mockLat, mockLng, "GPS Not Supported");
        }
    }
 
    // ==========================================================================
    // APP STATE TRANSITIONS (SAFE VS. FALL)
    // ==========================================================================
    function transitionToSafe() {
        isFallState = false;
 
        statusCard.className = "card status-card safe";
        statusEmoji.textContent = "🟢";
        statusTitle.textContent = "SAFE";
        statusDesc.textContent = "LAACB Active • Monitoring MPU6050";
 
        emergencyOverlay.classList.add("hidden");
        stopAlarmSiren();
 
        hwMpuState.textContent = "OK";
        hwMpuState.className = "hw-value state-green";
        hwServoState.textContent = "RETRACTED";
        hwServoState.className = "hw-value text-muted";
    }
 
    function transitionToFall() {
        if (isFallState) return;
        isFallState = true;
 
        statusCard.className = "card status-card danger";
        statusEmoji.textContent = "🔴";
        statusTitle.textContent = "FALL DETECTED";
        statusDesc.textContent = "FALL SENSOR TRIGGERED";
 
        // FIX 3: Set a synchronous placeholder in alertCoordinates BEFORE
        // showing the overlay, so it never briefly shows stale coordinates.
        alertCoordinates.textContent = "Retrieving GPS...";
        emergencyOverlay.classList.remove("hidden");
 
        startAlarmSiren();
        triggerVibrate();
 
        // GPS call is async — it will update alertCoordinates when it resolves
        getGPSLocation();
 
        hwMpuState.textContent = "FALL DETECTED";
        hwMpuState.className = "hw-value state-red";
        hwServoState.textContent = "DEPLOYED";
        hwServoState.className = "hw-value state-red";
    }
 
    btnSilenceAlert.addEventListener("click", () => {
        stopAlarmSiren();
    });
 
    btnDismissAlert.addEventListener("click", () => {
        transitionToSafe();
    });
 
    // ==========================================================================
    // EMERGENCY SUPERVISOR DIALER
    // ==========================================================================
 
    // FIX 4: Replaced window.location.href = tel:... which navigates away and
    // breaks the app on desktop. Now use a hidden <a> element to trigger the
    // native dialer, which is a no-op on desktop but works on mobile.
    function callSupervisor(source) {
        if (isDialing) return;
        isDialing = true;
 
        stopAlarmSiren();
 
        dialerPhoneNumber.textContent = supervisorNumber;
        dialerSource.textContent = source;
        dialerOverlay.classList.remove("hidden");
 
        // Open native dialer via temporary link — no page navigation side-effect
        const telLink = document.createElement("a");
        telLink.href = `tel:${supervisorNumber}`;
        telLink.style.display = "none";
        document.body.appendChild(telLink);
        telLink.click();
        document.body.removeChild(telLink);
 
        console.log(`Calling Supervisor at ${supervisorNumber} via ${source}`);
    }
 
    function hangUpCall() {
        isDialing = false;
        dialerOverlay.classList.add("hidden");
    }
 
    btnCallSupervisor.addEventListener("click", () => {
        callSupervisor("Manual SOS Button");
    });
 
    btnHangUp.addEventListener("click", () => {
        hangUpCall();
    });
 
    // ==========================================================================
    // SHAKE DETECTION (ACCELEROMETER SYSTEM)
    // ==========================================================================
    const SHAKE_THRESHOLD = 18;
 
    function handleDeviceMotion(event) {
        let acc = event.accelerationIncludingGravity || event.acceleration;
        if (!acc) return;
 
        let x = acc.x || 0;
        let y = acc.y || 0;
        let z = acc.z || 0;
        let acceleration = Math.sqrt(x * x + y * y + z * z);
        let checkVal = event.accelerationIncludingGravity
            ? Math.abs(acceleration - 9.8)
            : acceleration;
 
        if (checkVal > SHAKE_THRESHOLD) {
            const curTime = Date.now();
            if ((curTime - lastShakeTime) > 4000) {
                lastShakeTime = curTime;
                console.log(`Physical Shake Detected (value: ${checkVal.toFixed(1)})`);
                callSupervisor("Physical Phone Shake");
            }
        }
    }
 
    if (window.DeviceMotionEvent) {
        if (typeof DeviceMotionEvent.requestPermission === 'function') {
            btnConnectBle.addEventListener("click", () => {
                DeviceMotionEvent.requestPermission()
                    .then(permissionState => {
                        if (permissionState === 'granted') {
                            window.addEventListener('devicemotion', handleDeviceMotion);
                        }
                    })
                    .catch(console.error);
            }, { once: false });
        } else {
            window.addEventListener('devicemotion', handleDeviceMotion);
        }
    }
 
    // ==========================================================================
    // BLUETOOTH DATA STREAM & RECEIVER
    // ==========================================================================
    function updateBleUIConnected(deviceName) {
        isConnected = true;
        bleIcon.className = "icon-ble connected";
        bleStatusText.textContent = "🟢 Connected";
        bleStatusText.className = "status-badge connected";
        bleDeviceInfo.textContent = `Paired Device: ${deviceName || "ESP32-LAACB"}`;
        btnConnectBle.innerHTML = '<span class="btn-icon">🔌</span> DISCONNECT BELT';
        btnConnectBle.className = "btn btn-primary btn-orange";
    }
 
    function updateBleUIDisconnected() {
        isConnected = false;
        bleIcon.className = "icon-ble disconnected";
        bleStatusText.textContent = "🔴 Disconnected";
        bleStatusText.className = "status-badge disconnected";
        bleDeviceInfo.textContent = "No device connected. Pair to monitor safety.";
        btnConnectBle.innerHTML = '<span class="btn-icon">🔗</span> CONNECT BELT';
        btnConnectBle.className = "btn btn-primary btn-orange";
        transitionToSafe();
    }
 
    function parseIncomingBLEMessage(message) {
        const cleanMsg = message.trim().toUpperCase();
        console.log(`Received BLE Package: "${cleanMsg}"`);
 
        if (cleanMsg === "FALL") {
            transitionToFall();
        } else if (cleanMsg === "SAFE") {
            transitionToSafe();
        }
    }
 
    async function handleBleConnection() {
        if (isConnected) {
            if (bleDevice && bleDevice.gatt.connected) {
                bleDevice.gatt.disconnect();
            }
            updateBleUIDisconnected();
            return;
        }
 
        // FIX 6: Track whether the API itself is unavailable vs. user-cancelled.
        // Only auto-fall back to simulator if the API is genuinely unsupported —
        // not on user cancellation or auth errors, which would mislead the user.
        if (!navigator.bluetooth) {
            bleDeviceInfo.textContent = "Web Bluetooth not supported in this browser. Using Simulator Mode.";
            setTimeout(() => updateBleUIConnected("Simulated-ESP32-LAACB"), 800);
            return;
        }
 
        try {
            bleDeviceInfo.textContent = "Searching for ESP32 Bluetooth device...";
 
            bleDevice = await navigator.bluetooth.requestDevice({
                filters: [
                    { namePrefix: 'ESP32' },
                    { namePrefix: 'LAACB' }
                ],
                optionalServices: [BLE_SERVICE_UUID, 'generic_access']
            });
 
            bleDeviceInfo.textContent = "Linking GATT server...";
            const server = await bleDevice.gatt.connect();
 
            bleDeviceInfo.textContent = "Discovering services...";
            const service = await server.getPrimaryService(BLE_SERVICE_UUID);
 
            bleDeviceInfo.textContent = "Retrieving characteristics...";
            bleCharacteristic = await service.getCharacteristic(BLE_CHARACTERISTIC_UUID);
 
            await bleCharacteristic.startNotifications();
            bleCharacteristic.addEventListener('characteristicvaluechanged', (event) => {
                const value = new TextDecoder().decode(event.target.value);
                parseIncomingBLEMessage(value);
            });
 
            bleDevice.addEventListener('gattserverdisconnected', updateBleUIDisconnected);
            updateBleUIConnected(bleDevice.name);
            console.log("Real BLE GATT link established successfully.");
 
        } catch (error) {
            console.warn(`BLE Connection Failed: ${error.message}`);
 
            if (error.name === 'NotFoundError') {
                // User cancelled the device picker — do NOT auto-connect simulator
                bleDeviceInfo.textContent = "Pairing cancelled. Press Connect to try again.";
            } else if (error.name === 'SecurityError') {
                bleDeviceInfo.textContent = "GATT connection blocked. Ensure the page is served over HTTPS.";
            } else {
                // Unexpected error (e.g. OS-level BLE off, GATT error) — fall back to sim
                bleDeviceInfo.textContent = "Bluetooth unavailable. Switched to Simulator Mode.";
                setTimeout(() => updateBleUIConnected("Simulated-ESP32-LAACB"), 800);
            }
        }
    }
 
    btnConnectBle.addEventListener("click", handleBleConnection);
 
    // ==========================================================================
    // HARDWARE SIMULATOR TRIGGER HANDLERS
    // ==========================================================================
    simBtnConnect.addEventListener("click", () => {
        updateBleUIConnected("Simulator-ESP32");
    });
 
    simBtnDisconnect.addEventListener("click", () => {
        updateBleUIDisconnected();
    });
 
    simBtnSafe.addEventListener("click", () => {
        if (!isConnected) {
            alert("Please connect the Bluetooth Belt first!");
            return;
        }
        parseIncomingBLEMessage("SAFE");
    });
 
    simBtnFall.addEventListener("click", () => {
        if (!isConnected) {
            alert("Please connect the Bluetooth Belt first!");
            return;
        }
        parseIncomingBLEMessage("FALL");
    });
 
    // FIX 5: simBtnShake was missing the isConnected guard that simBtnFall
    // and simBtnSafe have — now consistent with the rest of the simulator buttons.
    simBtnShake.addEventListener("click", () => {
        if (!isConnected) {
            alert("Please connect the Bluetooth Belt first!");
            return;
        }
        console.log("Simulating physical phone shake gesture.");
        callSupervisor("Simulated Phone Shake");
    });
});
 
