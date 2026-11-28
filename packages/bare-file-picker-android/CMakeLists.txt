cmake_minimum_required(VERSION 4.0)

find_package(cmake-bare REQUIRED PATHS node_modules/cmake-bare)
find_package(cmake-fetch REQUIRED PATHS node_modules/cmake-fetch)
find_package(cmake-android REQUIRED PATHS node_modules/cmake-android)

project(bare_file_picker_android C CXX)

use_java()

fetch_package("github:holepunchto/libjstl")
fetch_package("github:holepunchto/libjnitl")

add_bare_module(bare_file_picker_android)

target_sources(
  ${bare_file_picker_android}
  PRIVATE
    binding.cc
)

target_link_libraries(
  ${bare_file_picker_android}
  PUBLIC
    jstl
    jnitl
)

set_target_properties(
  ${bare_file_picker_android}
  PROPERTIES
  C_STANDARD 11
  CXX_STANDARD 20
  CXX_SCAN_FOR_MODULES OFF
  POSITION_INDEPENDENT_CODE ON
)

# The Java compiles against the SDK platform CI installs, while the native
# code targets the app's minimum (ANDROID_PLATFORM).
find_android_jar(android_jar PLATFORM android-36)

set(CMAKE_JAVA_COMPILE_FLAGS --release 17)

bare_target(target)
bare_module_target("." _module NAME _name)

add_dex(
  bare_file_picker_android_classes
  SOURCES
    android/PickerBridge.java
    android/PickerActivity.java
    android/CaptureProvider.java
    android/Docs.java
  INCLUDE_JARS
    ${android_jar}
)

install(
  FILES
    $<TARGET_PROPERTY:bare_file_picker_android_classes,DEX_FILE>
  DESTINATION ${target}/${_name}
)
