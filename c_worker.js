// C Code Execution Worker using JSCPP
// JSCPP is loaded from CDN inside the worker

importScripts("https://cdn.jsdelivr.net/npm/jscpp@2.0.3/dist/JSCPP.es5.min.js");

self.postMessage({ engineLoaded: true });

self.onmessage = async (event) => {
    const { id, codeStr, inputStr, expectedStr } = event.data;
    try {
        const startTime = performance.now();
        let actualOutput = "";
        let errorMsg = null;

        // Prepare input: JSCPP reads from a string via stdio config
        const inputLines = inputStr.split("\n");
        let inputIndex = 0;

        try {
            const config = {
                stdio: {
                    write: function (s) {
                        actualOutput += s;
                    },
                    drain: function () {
                        // Read one line from input
                        if (inputIndex < inputLines.length) {
                            return inputLines[inputIndex++] + "\n";
                        }
                        return "\n";
                    }
                },
                unsigned_overflow: "warn"
            };

            JSCPP.run(codeStr, "", config);
        } catch (e) {
            errorMsg = e.message || String(e);
        }

        const elapsed = (performance.now() - startTime) / 1000; // seconds

        if (errorMsg) {
            // Build error HTML
            const escapedError = errorMsg
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;");
            const diff_html = `<h5>Compilation / Runtime Error</h5><div class='bg-dark text-danger p-3 rounded font-monospace' style='white-space: pre-wrap;'>${escapedError}</div>`;
            
            // Extract short error
            const errLines = errorMsg.trim().split("\n");
            const shortErr = errLines[errLines.length - 1] || "Unknown Error";

            self.postMessage({
                id,
                success: true,
                result: {
                    status: `Error: ${shortErr}`,
                    time: elapsed,
                    diff_html: diff_html,
                    error_details: errorMsg
                }
            });
            return;
        }

        // Compare output
        const actualLines = actualOutput.replace(/\r\n/g, "\n").trimEnd().split("\n");
        const expectedLines = expectedStr.replace(/\r\n/g, "\n").trimEnd().split("\n");

        const status = arraysEqual(actualLines, expectedLines) ? "Identical!" : "Different";

        // Generate diff HTML
        const diff_html = generateDiffHtml(expectedLines, actualLines);

        self.postMessage({
            id,
            success: true,
            result: { status, time: elapsed, diff_html }
        });
    } catch (error) {
        self.postMessage({ id, success: false, error: error.message });
    }
};

function arraysEqual(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false;
    }
    return true;
}

function escapeHtml(str) {
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function generateDiffHtml(expected, actual) {
    const maxLen = Math.max(expected.length, actual.length);
    let html = `<table class="diff" style="width:100%; border-collapse:collapse;">
        <thead>
            <tr>
                <th class="diff_header" style="width:40px;">#</th>
                <th style="padding:10px 12px; background:var(--diff-hdr, #f8fafc); font-weight:bold;">Expected Output</th>
                <th class="diff_next" style="width:15px;"></th>
                <th class="diff_header" style="width:40px;">#</th>
                <th style="padding:10px 12px; background:var(--diff-hdr, #f8fafc); font-weight:bold;">Actual Output</th>
            </tr>
        </thead><tbody>`;

    for (let i = 0; i < maxLen; i++) {
        const expLine = i < expected.length ? expected[i] : "";
        const actLine = i < actual.length ? actual[i] : "";
        const lineNum = i + 1;

        let expClass = "";
        let actClass = "";

        if (i >= expected.length) {
            actClass = "diff_add";
        } else if (i >= actual.length) {
            expClass = "diff_sub";
        } else if (expLine !== actLine) {
            expClass = "diff_chg";
            actClass = "diff_chg";
        }

        html += `<tr>
            <td class="diff_header">${i < expected.length ? lineNum : ""}</td>
            <td class="${expClass}">${escapeHtml(expLine)}</td>
            <td class="diff_next"></td>
            <td class="diff_header">${i < actual.length ? lineNum : ""}</td>
            <td class="${actClass}">${escapeHtml(actLine)}</td>
        </tr>`;
    }

    html += "</tbody></table>";
    return html;
}
