import mongoose from "mongoose";

// Schema for materials (PDFs)
const materialSchema = new mongoose.Schema({
  type: { type: String, default: "pdf" },
  name: String,
  url: String
}); 

// Main course schema
const courseSchema = new mongoose.Schema({
  _id: String,            // course code, e.g., "CSC101"
  title: String,          // full course name
  topics: [String],       // list of topics
  materials: [materialSchema] // uploaded PDFs
}, {timestamps: true});

export default mongoose.model("Course", courseSchema);