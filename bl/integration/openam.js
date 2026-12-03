'use strict';

/**
 * @license
 * Copyright SOAJS All Rights Reserved.
 *
 * Use of this source code is governed by an Apache license that can be
 * found in the LICENSE file at the root of this repository
 */

/* global fetch, AbortSignal */
const driverConfig = require('./../../config.js');
const lib = require("./lib.js");

// the form body request sent: subjectid=<token> encoded as RFC 3986, nothing for an undefined token
function form(token) {
	if (token === undefined) {
		return "";
	}
	let value = encodeURIComponent(token === null ? "" : String(token)).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
	return "subjectid=" + value;
}

// POST the token to OpenAM; cb(error, statusCode, body) outside the promise
function post(url, token, timeout, cb) {
	let finish = (error, statusCode, body) => process.nextTick(() => cb(error, statusCode, body));
	let init = {
		"method": "POST",
		"headers": {"content-type": "application/x-www-form-urlencoded"},
		"body": form(token),
		"redirect": "manual",
		"signal": AbortSignal.timeout(timeout)
	};
	try {
		fetch(url, init)
			.then((res) => res.text().then((text) => finish(null, res.status, text)))
			.catch((error) => {
				if (error && (error.name === "TimeoutError" || error.name === "AbortError")) {
					let e = new Error("ETIMEDOUT");
					e.code = "ETIMEDOUT";
					return finish(e);
				}
				// fetch fails with "fetch failed" and the error of the connection as its cause
				return finish(error && error.cause ? error.cause : error);
			});
	} catch (error) {
		finish(error);
	}
}

let main = {
	"login": (soajs, data, cb) => {
		let token = data.token;
		let openam;
		
		if (soajs.servicesConfig && soajs.servicesConfig.oauth && soajs.servicesConfig.oauth.openam) {
			openam = soajs.servicesConfig.oauth.openam;
		}
		else {
			return cb({"code": 420, "msg": driverConfig.errors[420]});
		}
		
		let openamAttributesURL = openam.attributesURL;
		let openamAttributesMap = openam.attributesMap;
		let openamTimeout = openam.timeout || 10000;
		
		post(openamAttributesURL, token, openamTimeout, (error, statusCode, body) => {
			let userRecord;
			
			if (error) {
				soajs.log.error(error.message);
				return cb({"code": 710, "msg": driverConfig.errors[710]});
			}
			
			if (statusCode !== 200) {
				soajs.log.error("OpenAM token invalid!");
				return cb({"code": 711, "msg": driverConfig.errors[711]});
			}
			
			try {
				userRecord = JSON.parse(body);
			} catch (err) {
				soajs.log.error("OpenAM response invalid!");
				return cb({"code": 713, "msg": driverConfig.errors[713]});
			}
			
			soajs.log.debug('Authenticated!');
			
			let driver = lib.getDriver("openam");
			if (!driver) {
				return cb(new Error("Unable to get driver: openam"));
			}
			let user = {
				"userRecord": userRecord,
				"attributesMap": openamAttributesMap
			};
			driver.mapProfile(user, (err, profile) => {
				if (err) {
					soajs.log.error(err.message);
					return cb({"code": 411, "msg": driverConfig.errors[411] + " - " + err.message});
				}
				if (!profile) {
					return cb({"code": 412, "msg": driverConfig.errors[412]});
				}
				cb(null, profile);
			});
		});
	}
};

module.exports = main;