const { GoogleGenerativeAI } = require("@google/generative-ai");
const readline = require('readline');

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

console.log("==========================================");
console.log("   Gemini API Diagnostic Tool (Terminal)  ");
console.log("==========================================");
console.log("This script will test if your API Key can connect to Google's servers.");
console.log("");

rl.question('Please enter your Google Gemini API Key: ', async (apiKey) => {
    if (!apiKey || apiKey.trim() === "") {
        console.error("❌ Error: API Key cannot be empty.");
        rl.close();
        return;
    }

    const genAI = new GoogleGenerativeAI(apiKey.trim());

    const modelsToTest = [
        "gemini-1.5-flash",
        "gemini-pro",
        "gemini-1.5-pro",
        "gemini-2.0-flash-exp"
    ];

    console.log(`\nTesting ${modelsToTest.length} models...\n`);

    for (const modelName of modelsToTest) {
        process.stdout.write(`Testing [${modelName}]... `);
        try {
            const model = genAI.getGenerativeModel({ model: modelName });
            const result = await model.generateContent("Say 'OK'");
            const response = await result.response;
            const text = response.text();

            console.log(`✅ SUCCESS!`);
            console.log(`   Response: "${text.trim()}"`);
        } catch (error) {
            console.log(`❌ FAILED`);
            console.log(`   Error: ${error.message}`);

            if (error.message.includes("404")) {
                console.log("   -> Model not found or not supported for this key/region.");
            } else if (error.message.includes("429")) {
                console.log("   -> Quota exceeded (Too many requests).");
            } else if (error.message.includes("API_KEY_INVALID")) {
                console.log("   -> API Key is invalid.");
            }
        }
        console.log("------------------------------------------");
    }


    console.log("   Listing Available Models (REST API)    ");
    console.log("------------------------------------------");

    try {
        const fetch = (await import('node-fetch')).default || global.fetch;
        if (!fetch) {
            console.log("Context: Node environment without fetch. Skipping list checks.");
        } else {
            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey.trim()}`);
            const data = await response.json();

            if (data.error) {
                console.log(`❌ FAILED to list models: ${data.error.message}`);
            } else if (data.models) {
                console.log(`✅ FOUND ${data.models.length} MODELS:`);
                data.models.forEach(m => {
                    if (m.name.includes("gemini")) {
                        console.log(`   - ${m.name.replace('models/', '')} (${m.version})`);
                    }
                });
            } else {
                console.log("❓ No models returned. Response:", JSON.stringify(data));
            }
        }
    } catch (e) {
        console.log(`⚠️ Could not list models: ${e.message}`);
    }

    console.log("\nDiagnostic complete.");
    rl.close();
});
