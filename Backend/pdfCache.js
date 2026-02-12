import fs from "fs";
import path from "path";
import * as pdfParse from "pdf-parse";
import Course from "./courses.js";

//const pdfParse = pdfParsePkg.default || pdfParsePkg;
const PDF_DIR = "./upload"; // folder with PDFs
const pdfCache = {};        // { courseId: "full text" }

export async function loadPDFs() {
    const courses = await Course.find();
    
    for (const course of courses) {
        let fullText = "";
        for (const mat of course.materials) {
            const pdfPath = path.join(mat.url);
            if (fs.existsSync(pdfPath)) {
                try {
                    const buffer = fs.readFileSync(pdfPath);
                    const data = await pdfParse(buffer);
                    fullText += "\n\n" + data.text;
                } catch (err) {
                    console.error(`Error parsing PDF ${mat.name}:`, err.message);
                }
            } else {
                console.warn(`PDF not found: ${pdfPath}`);
            }
        }
        pdfCache[course._id] = fullText;
        console.log(`Cached PDFs for course ${course._id}`);
    }

    console.log("All PDFs loaded into memory.");
}

// Get cached text
export function getCoursePDFText(courseId) {
    return pdfCache[courseId] || "";
}